from fastapi import FastAPI, File, UploadFile, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, EmailStr, validator
from passlib.hash import bcrypt
from jose import jwt, JWTError
from pymongo import MongoClient
from tensorflow.keras.models import load_model
from tensorflow.keras.applications.resnet50 import preprocess_input
import numpy as np
from PIL import Image, UnidentifiedImageError
import datetime
import io
import json
import uuid
from bson import ObjectId
from bson.errors import InvalidId
from fastapi.staticfiles import StaticFiles
import os
import secrets

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
API_BASE = "http://127.0.0.1:8000"

# ------------------ App setup ------------------
app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],  # frontend
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ------------------ ML model ------------------
# 1) The 8-disease model (training_output_8class/, from train_8class.ipynb) is used when it is there.
#    Input: RGB -> resize to 224x224 (bicubic) -> raw 0-255 pixels; scaling is inside the model.
# 2) Otherwise the older melanoma-only model is used, as before:
#    training_output/ (train_resnet50.py) or resnet50_final.h5, with ResNet50 preprocessing.
MULTI_DIR = os.path.join(BASE_DIR, "training_output_8class")
MULTI_INFO_PATH = os.path.join(MULTI_DIR, "model_info.json")
MULTICLASS = os.path.exists(MULTI_INFO_PATH) and os.path.exists(os.path.join(MULTI_DIR, "model.keras"))

if MULTICLASS:
    with open(MULTI_INFO_PATH, encoding="utf-8") as f:
        MODEL_INFO = json.load(f)
    MODEL_PATH = os.path.join(MULTI_DIR, MODEL_INFO.get("model_file", "model.keras"))
    CLASSES = MODEL_INFO["classes"]                      # e.g. ["ak", "bcc", ..., "vasc"]
    CLASS_NAMES = dict(zip(CLASSES, MODEL_INFO["class_names"]))
    CLASS_TYPES = dict(zip(CLASSES, MODEL_INFO["class_types"]))
    MALIGNANT = set(MODEL_INFO.get("malignant_classes", ["bcc", "mel", "scc"]))
    THRESHOLD = 0.5          # chance of a skin-cancer type at or above this counts as high risk
    MEDIUM_FROM = 0.3        # ...and from this value up as medium risk
    UNSURE_BELOW = 0.5       # top match below this: the model is not sure
    POSITIVE_CLASS = "malignant"
else:
    MODEL_INFO_PATH = os.path.join(BASE_DIR, "training_output", "model_info.json")
    if os.path.exists(MODEL_INFO_PATH):
        with open(MODEL_INFO_PATH, encoding="utf-8") as f:
            MODEL_INFO = json.load(f)
        MODEL_PATH = os.path.join(BASE_DIR, "training_output", MODEL_INFO["model_file"])
    else:
        MODEL_INFO = {"model_file": "resnet50_final.h5", "threshold": 0.5,
                      "img_size": 224, "positive_class": "melanoma"}
        MODEL_PATH = os.path.join(BASE_DIR, "resnet50_final.h5")
    THRESHOLD = float(MODEL_INFO.get("threshold", 0.5))
    POSITIVE_CLASS = MODEL_INFO.get("positive_class", "melanoma")

ARCH_NAMES = {"efficientnetb0": "EfficientNetB0", "efficientnetv2b3": "EfficientNetV2B3",
              "densenet201": "DenseNet201", "mobilenetv2": "MobileNetV2", "cnn": "custom CNN"}
MODEL_NAME = (ARCH_NAMES.get(MODEL_INFO.get("architecture", ""), MODEL_INFO.get("architecture", "CNN"))
              if MULTICLASS else os.path.basename(MODEL_PATH))
IMG_SIZE = int(MODEL_INFO.get("img_size", 224))
LABELS = {
    # positive class -> (label when flagged, label when not flagged)
    "melanoma": ("Possible melanoma", "Melanoma unlikely"),
    "malignant": ("Possibly malignant", "Likely benign"),
}
LABEL_POSITIVE, LABEL_NEGATIVE = LABELS.get(POSITIVE_CLASS, LABELS["melanoma"])

model = load_model(MODEL_PATH, compile=False)
print(f"Loaded model {MODEL_NAME} from {MODEL_PATH}")

# ------------------ Skin-photo check ------------------
# Rejects pictures that are not close-up photos of skin (screenshots, objects, animals, documents...).
# It compares the picture with 160 real skin-lesion photos in the 8-disease model's own feature space
# (the layer just before the class scores). Average similarity to the 5 closest: below REJECT_BELOW is
# rejected, below WARN_BELOW is accepted with a warning. Measured on 1,090 non-skin pictures and 80
# held-out + 480 altered skin photos: see training_output_8class/skin_check_report.txt.
SKIN_CHECK = None
if MULTICLASS:
    ref_path = os.path.join(MULTI_DIR, "skin_reference.npz")
    if os.path.exists(ref_path):
        from tensorflow.keras import Model as _KModel
        _ref = np.load(ref_path)
        SKIN_CHECK = {
            "features": _ref["features"].astype("float32"),
            "k": int(_ref["k"]),
            "reject_below": float(_ref["reject_below"]),
            "warn_below": float(_ref["warn_below"]),
            "model": _KModel(model.input, [model.output, model.get_layer("gap").output]),
        }
        print(f"Skin-photo check on: {len(SKIN_CHECK['features'])} reference photos, "
              f"reject below {SKIN_CHECK['reject_below']:.2f}, warn below {SKIN_CHECK['warn_below']:.2f}")
    else:
        print("Skin-photo check off: training_output_8class/skin_reference.npz not found")

# ------------------ MongoDB setup ------------------
client = MongoClient("mongodb://localhost:27017/")
db = client["melanoma_db"]
users = db["users"]
analysis_results = db["analysis_results"]

# ------------------ Uploads folder ------------------
UPLOAD_DIR = os.path.join(BASE_DIR, "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")

# ------------------ JWT ------------------
def _read_env_file(path: str) -> dict:
    """Reads KEY=VALUE lines from a .env file, if there is one."""
    values = {}
    try:
        with open(path, encoding="utf-8-sig") as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith("#") and "=" in line:
                    k, v = line.split("=", 1)
                    values[k.strip()] = v.strip().strip('"').strip("'")
    except FileNotFoundError:
        pass
    return values

# The key that signs login tokens is kept out of the code (and out of GitHub).
# Put SKINVISION_JWT_SECRET=<a long random text> in the .env file next to main.py, or set it as an environment variable.
# Without one, a random key is made at start-up, so everyone is logged out whenever the backend restarts.
SECRET_KEY = (
    os.environ.get("SKINVISION_JWT_SECRET")
    or _read_env_file(os.path.join(BASE_DIR, ".env")).get("SKINVISION_JWT_SECRET")
    or secrets.token_hex(32)
)
security = HTTPBearer()
optional_security = HTTPBearer(auto_error=False)

def create_token(data: dict):
    return jwt.encode(data, SECRET_KEY, algorithm="HS256")

def decode_token(token: str):
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=["HS256"])
        return payload
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid token")

def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    token = credentials.credentials
    payload = decode_token(token)
    user = users.find_one({"email": payload.get("sub")})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user

def get_optional_user(credentials: HTTPAuthorizationCredentials | None = Depends(optional_security)):
    """Returns the logged-in user if a valid token was sent, otherwise None."""
    if credentials is None:
        return None
    try:
        payload = jwt.decode(credentials.credentials, SECRET_KEY, algorithms=["HS256"])
    except JWTError:
        return None
    return users.find_one({"email": payload.get("sub")})

def get_current_admin(user: dict = Depends(get_current_user)):
    if not user.get("isAdmin", False):
        raise HTTPException(status_code=403, detail="Admin access required")
    return user

# ------------------ Helpers ------------------
def to_iso(value):
    """MongoDB returns UTC datetimes without a timezone; add 'Z' so browsers read them as UTC."""
    if isinstance(value, datetime.datetime):
        if value.tzinfo is None:
            return value.isoformat() + "Z"
        return value.isoformat()
    return None

def label_for(prediction: str):
    if prediction == "malignant":
        return LABEL_POSITIVE
    if prediction == "benign":
        return LABEL_NEGATIVE
    return "Unknown"

def risk_level_for(prediction: str):
    return {"malignant": "high", "benign": "low"}.get(prediction, "unknown")

def describe_multiclass(probs: np.ndarray):
    """Turns the 8 class probabilities into the result shown to the user."""
    order = np.argsort(probs)[::-1]
    top = CLASSES[int(order[0])]
    top_p = float(probs[order[0]])
    p_mal = float(sum(probs[CLASSES.index(c)] for c in MALIGNANT if c in CLASSES))
    name = CLASS_NAMES[top]
    kind = CLASS_TYPES[top]

    unsure = top_p < UNSURE_BELOW
    if kind == "malignant" or p_mal >= THRESHOLD:
        risk = "high"
    elif kind == "pre-cancerous" or p_mal >= MEDIUM_FROM:
        risk = "medium"
    else:
        risk = "low"

    if risk == "high":
        # most likely skin-cancer type, even if a harmless type is slightly ahead
        mal_top = max((c for c in CLASSES if c in MALIGNANT), key=lambda c: probs[CLASSES.index(c)])
        label = f"Possible {CLASS_NAMES[mal_top].lower()}"
        summary = (f"{CLASS_NAMES[mal_top]} is a type of skin cancer. This is not a diagnosis, "
                   "but please see a dermatologist soon.")
    elif top == "nv" and risk == "low" and not unsure:
        label = "No disease found"
        summary = ("The spot looks like a common mole (melanocytic nevus), which is not a disease. "
                   "Keep an eye on it and see a doctor if it changes in size, shape or colour.")
    elif kind == "pre-cancerous":
        label = name
        summary = (f"{name} is a rough, sun-damaged patch that can turn into skin cancer if it is not "
                   "treated. Please show it to a doctor.")
    elif top == "nv":
        label = "Likely a common mole"
        summary = ("The spot looks most like a common mole (melanocytic nevus), which is not a disease"
                   + (f", but the model also gives a {p_mal * 100:.0f}% chance of a skin-cancer type. "
                      "Please have it checked by a doctor." if risk == "medium" else
                      ". Keep an eye on it and see a doctor if it changes in size, shape or colour."))
    elif risk == "medium":
        label = name
        summary = (f"{CLASS_NAMES[top]} is the closest match, but the model also gives a "
                   f"{p_mal * 100:.0f}% chance of a skin-cancer type. Please have it checked by a doctor.")
    else:
        label = name
        summary = (f"{name} is a harmless (benign) skin growth. See a doctor if it changes, "
                   "bleeds or itches.")

    if unsure:
        summary += (f" The model is not sure about this photo (closest match {top_p * 100:.0f}%), "
                    "so treat the result with extra caution.")

    return {
        "prediction": "malignant" if risk == "high" else "benign",
        "label": label,
        "summary": summary,
        "risk_level": risk,
        "risk_score": round(p_mal * 100, 1),          # chance of a skin-cancer type, in %
        "threshold": round(THRESHOLD * 100, 1),
        "disease_code": top,
        "disease_name": name,
        "disease_type": kind,
        "confidence": round(top_p * 100, 1),
        "uncertain": unsure,
        "probabilities": {c: round(float(probs[i]), 4) for i, c in enumerate(CLASSES)},
    }

def check_skin_photo(features: np.ndarray):
    """Returns (status, similarity): status is 'ok', 'unusual' or 'not_skin'."""
    f = features / (np.linalg.norm(features) + 1e-12)
    sims = SKIN_CHECK["features"] @ f
    k = SKIN_CHECK["k"]
    similarity = float(np.sort(sims)[-k:].mean())
    if similarity < SKIN_CHECK["reject_below"]:
        return "not_skin", similarity
    if similarity < SKIN_CHECK["warn_below"]:
        return "unusual", similarity
    return "ok", similarity

def serialize_analysis(a: dict):
    prediction = a.get("prediction", "unknown")
    filename = a.get("filename")
    return {
        "id": str(a["_id"]),
        "prediction": prediction,
        "label": a.get("label") or label_for(prediction),
        "risk_level": a.get("risk_level") or risk_level_for(prediction),
        "risk_score": a.get("risk_score"),
        "threshold": a.get("threshold"),
        "model": a.get("model"),
        "image_url": f"{API_BASE}/uploads/{filename}" if filename else None,
        "created_at": to_iso(a.get("created_at")),
        "userId": a.get("userId"),
        "userName": a.get("userName"),
        # 8-disease results (missing on analyses made with the older melanoma-only model)
        "summary": a.get("summary"),
        "disease_code": a.get("disease_code"),
        "disease_name": a.get("disease_name"),
        "disease_type": a.get("disease_type"),
        "confidence": a.get("confidence"),
        "uncertain": a.get("uncertain"),
        "probabilities": a.get("probabilities"),
        "image_check": a.get("image_check"),
    }

def find_analysis_or_404(analysis_id: str):
    try:
        obj_id = ObjectId(analysis_id)
    except (InvalidId, TypeError):
        raise HTTPException(status_code=404, detail="Analysis not found")
    analysis = analysis_results.find_one({"_id": obj_id})
    if not analysis:
        raise HTTPException(status_code=404, detail="Analysis not found")
    return analysis

# ------------------ Schemas ------------------
class UserSignup(BaseModel):
    fullname: str
    email: EmailStr
    password: str
    confirm_password: str

    @validator("confirm_password")
    def passwords_match(cls, v, values, **kwargs):
        if "password" in values and v != values["password"]:
            raise ValueError("Passwords do not match")
        return v

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserUpdate(BaseModel):
    fullname: str | None = None
    password: str | None = None
    isAdmin: bool | None = None

# ------------------ Auth routes ------------------
@app.post("/Signup")
def register(user: UserSignup):
    if users.find_one({"email": user.email}):
        raise HTTPException(status_code=400, detail="Email already registered")

    hashed_pw = bcrypt.hash(user.password)
    users.insert_one({
        "fullname": user.fullname,
        "email": user.email,
        "password": hashed_pw,
        "isAdmin": False,
        "createdAt": datetime.datetime.utcnow()
    })
    return {"msg": "User created successfully"}


@app.post("/Login")
def login(user: UserLogin):
    db_user = users.find_one({"email": user.email})
    if not db_user or not bcrypt.verify(user.password, db_user["password"]):
        raise HTTPException(status_code=400, detail="Invalid credentials")

    token = create_token({"sub": user.email})
    return {
        "access_token": token,
        "user": {
            "id": str(db_user["_id"]),
            "name": db_user.get("fullname", ""),
            "email": db_user["email"],
            "isAdmin": db_user.get("isAdmin", False)
        }
    }

@app.get("/protected")
def protected_route(user: dict = Depends(get_current_user)):
    return {"msg": f"Hello, {user['fullname']}!"}

# ------------------ Prediction routes ------------------
@app.post("/predict")
async def predict(file: UploadFile = File(...), user: dict | None = Depends(get_optional_user)):
    try:
        contents = await file.read()
        try:
            img = Image.open(io.BytesIO(contents)).convert("RGB")
        except (UnidentifiedImageError, OSError):
            raise HTTPException(status_code=400, detail="The uploaded file is not a valid image.")

        img = img.resize((IMG_SIZE, IMG_SIZE), Image.BICUBIC)
        common = {
            "original_filename": os.path.basename(file.filename or ""),
            "model": MODEL_NAME,
            "userId": str(user["_id"]) if user else None,
            "userName": user.get("fullname") if user else None,
            "created_at": datetime.datetime.utcnow(),
        }

        if MULTICLASS:
            x = np.expand_dims(np.array(img).astype("float32"), axis=0)   # raw 0-255
            image_check = None
            if SKIN_CHECK is not None:
                probs, feats = SKIN_CHECK["model"].predict(x, verbose=0)
                image_check, similarity = check_skin_photo(feats[0])
                if image_check == "not_skin":
                    # Nothing is saved for pictures that are not skin photos
                    raise HTTPException(
                        status_code=422,
                        detail="Not a valid image: this does not look like a close-up photo of skin. "
                               "Please upload a clear, close-up photo of the skin spot.",
                    )
            else:
                probs = model.predict(x, verbose=0)
            result = describe_multiclass(probs[0])
            if image_check:
                result["image_check"] = image_check
        else:
            # Older melanoma-only model: ResNet50 preprocessing
            x = np.expand_dims(preprocess_input(np.array(img).astype("float32")), axis=0)
            score = float(model.predict(x, verbose=0)[0][0])
            prediction = "malignant" if score >= THRESHOLD else "benign"
            result = {
                "prediction": prediction,
                "label": label_for(prediction),
                "risk_level": risk_level_for(prediction),
                "risk_score": round(score * 100, 1),   # model probability, in %
                "threshold": round(THRESHOLD * 100, 1),  # decision threshold, in %
            }

        # Save the upload under a safe, unique name (only after it passed the checks)
        ext = os.path.splitext(file.filename or "")[1].lower()
        if ext not in {".jpg", ".jpeg", ".png", ".bmp", ".webp"}:
            ext = ".jpg"
        filename = f"{datetime.datetime.utcnow().strftime('%Y%m%d%H%M%S')}_{uuid.uuid4().hex[:8]}{ext}"
        with open(os.path.join(UPLOAD_DIR, filename), "wb") as buffer:
            buffer.write(contents)

        doc = {"filename": filename, **common, **result}
        inserted = analysis_results.insert_one(doc)
        doc["_id"] = inserted.inserted_id
        return serialize_analysis(doc)

    except HTTPException:
        raise
    except Exception as e:
        print("Prediction failed:", e)
        raise HTTPException(status_code=500, detail=f"Prediction failed: {e}")


@app.post("/predict/live")
async def predict_live(file: UploadFile = File(...)):
    """Quick look at one camera frame for the live camera view.
    Nothing is saved and no login is needed; the full result comes from /predict when the photo is taken."""
    if not MULTICLASS:
        raise HTTPException(status_code=501, detail="The live camera view needs the 8-disease model.")
    contents = await file.read()
    if len(contents) > 3_000_000:
        raise HTTPException(status_code=413, detail="Camera frame is too large.")
    try:
        img = Image.open(io.BytesIO(contents)).convert("RGB")
    except (UnidentifiedImageError, OSError):
        raise HTTPException(status_code=400, detail="The camera frame could not be read.")
    x = np.expand_dims(np.array(img.resize((IMG_SIZE, IMG_SIZE), Image.BICUBIC)).astype("float32"), axis=0)
    try:
        if SKIN_CHECK is not None:
            probs, feats = SKIN_CHECK["model"].predict_on_batch(x)
            image_check, similarity = check_skin_photo(np.asarray(feats)[0])
        else:
            probs, image_check, similarity = model.predict_on_batch(x), None, None
    except Exception as e:
        print("Live check failed:", e)
        raise HTTPException(status_code=500, detail="Live check failed.")
    if image_check == "not_skin":
        return {"skin": False, "image_check": image_check, "similarity": round(similarity, 3)}
    r = describe_multiclass(np.asarray(probs)[0])
    return {
        "skin": True,
        "image_check": image_check,
        "similarity": round(similarity, 3) if similarity is not None else None,
        "label": r["label"],
        "disease_name": r["disease_name"],
        "confidence": r["confidence"],
        "risk_level": r["risk_level"],
        "risk_score": r["risk_score"],
        "uncertain": r["uncertain"],
    }


@app.get("/get-analysis/{analysis_id}")
def get_analysis(analysis_id: str, user: dict = Depends(get_current_user)):
    analysis = find_analysis_or_404(analysis_id)
    owner = analysis.get("userId")
    if owner and owner != str(user["_id"]) and not user.get("isAdmin", False):
        raise HTTPException(status_code=403, detail="You can only view your own analyses")
    return serialize_analysis(analysis)


@app.get("/my-analyses")
def my_analyses(user: dict = Depends(get_current_user), limit: int = 100):
    cursor = analysis_results.find({"userId": str(user["_id"])}).sort("created_at", -1).limit(limit)
    return [serialize_analysis(a) for a in cursor]


@app.get("/admin/analyses", dependencies=[Depends(get_current_admin)])
def list_analyses(skip: int = 0, limit: int = 1000):
    """
    Returns all analyses with user info (userName, date, riskLevel)
    """
    result = []
    cursor = analysis_results.find().sort("created_at", -1).skip(skip).limit(limit)
    for analysis in cursor:
        item = serialize_analysis(analysis)
        user_name = item["userName"]
        if not user_name and item["userId"]:
            try:
                user_doc = users.find_one({"_id": ObjectId(str(item["userId"]))})
                if user_doc:
                    user_name = user_doc.get("fullname")
            except (InvalidId, TypeError):
                pass

        result.append({
            "id": item["id"],
            "userId": item["userId"],
            "userName": user_name or "Guest (not logged in)",
            "date": item["created_at"],
            "riskLevel": item["risk_level"],
            "riskScore": item["risk_score"],
            "label": item["label"],
        })
    return result


# ------------------ Admin CRUD routes ------------------
@app.get("/admin/users", dependencies=[Depends(get_current_admin)])
def list_users(skip: int = 0, limit: int = 50):
    result = []
    cursor = users.find().skip(skip).limit(limit)
    for user in cursor:
        result.append({
            "id": str(user["_id"]),
            "fullname": user["fullname"],
            "email": user["email"],
            "isAdmin": user.get("isAdmin", False),
            "dateJoined": user.get("createdAt").isoformat() if user.get("createdAt") else None
        })
    return result



@app.get("/admin/users/{user_id}", dependencies=[Depends(get_current_admin)])
def get_user(user_id: str):
    try:
        obj_id = ObjectId(user_id)
    except:
        raise HTTPException(status_code=400, detail="Invalid user ID format")

    user = users.find_one({"_id": obj_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    return {
        "id": str(user["_id"]),
        "fullname": user["fullname"],
        "email": user["email"],
        "isAdmin": user.get("isAdmin", False)
    }

@app.put("/admin/users/{user_id}", dependencies=[Depends(get_current_admin)])
def update_user(user_id: str, data: UserUpdate):
    try:
        obj_id = ObjectId(user_id)
    except:
        raise HTTPException(status_code=400, detail="Invalid user ID format")

    update_data = {}
    if data.fullname:
        update_data["fullname"] = data.fullname
    if data.password:
        update_data["password"] = bcrypt.hash(data.password)
    if data.isAdmin is not None:
        update_data["isAdmin"] = data.isAdmin

    if not update_data:
        raise HTTPException(status_code=400, detail="No valid fields to update")

    result = users.update_one({"_id": obj_id}, {"$set": update_data})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="User not found")

    return {"msg": "User updated successfully"}

@app.delete("/admin/users/{user_id}", dependencies=[Depends(get_current_admin)])
def delete_user(user_id: str):
    try:
        obj_id = ObjectId(user_id)
    except:
        raise HTTPException(status_code=400, detail="Invalid user ID format")

    result = users.delete_one({"_id": obj_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="User not found")

    return {"msg": "User deleted successfully"}
