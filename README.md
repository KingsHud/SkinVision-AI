# Smart Dermatology: AI-Driven Early Skin Disease Recognition and Analysis

**SkinVision AI** is a web application that looks at a photo of a skin spot and estimates which of 8 skin conditions it most resembles, using a convolutional neural network (CNN). It was built as a final-year BSc (Hons) IT project.

> **Not a medical device.** Results are an educational estimate, not a diagnosis. Anyone worried about a skin spot should see a dermatologist.

## Features

- **8-disease analysis**: actinic keratosis, basal cell carcinoma, benign keratosis, dermatofibroma, melanoma, melanocytic nevus (mole), squamous cell carcinoma and vascular lesion, with a probability for each and a low / medium / high risk level.
- **Not-a-skin-photo check**: pictures that are not skin spots are rejected with a "Not a valid image" message instead of a made-up result.
- **Live camera**: take a photo in the browser, with tips on light and focus and a live preview check while aiming (the preview check is not saved).
- **Accounts**: sign up and log in; your analyses are saved to your history, with a detailed result page and a PDF report. Guests can analyse without an account (nothing is linked to them).
- **Admin dashboard**: all analyses and users, for accounts marked as admin.
- **Chat assistant**: a rule-based assistant (no outside AI service) that explains results and diseases, gives safety advice and finds skin hospitals in Nepal near you, with map and directions links.
- Light and dark theme, works on phones.

## Tech stack

| Part | Technology |
|---|---|
| Model | TensorFlow / Keras, EfficientNetB0 (transfer learning from ImageNet) |
| Backend | Python 3.11, FastAPI, Uvicorn |
| Database | MongoDB (`melanoma_db`: `users`, `analysis_results`) |
| Frontend | React, Vite, TypeScript, Tailwind CSS |
| Login | bcrypt password hashes, JWT tokens |

## Model and results

The website uses `training_output_8class/model.keras`: EfficientNetB0, 224 × 224 px, trained on an NVIDIA Tesla T4 GPU.

- **Data:** ISIC 2019 Training set (BCN_20000, HAM10000 and MSK collections), licence CC BY-NC 4.0.
- **Split:** 70 / 15 / 15 by lesion (photos of the same lesion stay in the same part), stratified by disease, seed 42. That gives 17,684 training, 3,831 validation and 3,812 test photos.

Test-set results of the deployed model, taken from `training_output_8class/model_info.json`:

| Metric | Value |
|---|---|
| Accuracy | 0.649 |
| Balanced accuracy (average recall over the 8 diseases) | 0.551 |
| Macro F1 | 0.492 |
| Macro ROC AUC (one-vs-rest) | 0.914 |
| Cancer vs benign AUC | 0.853 |
| Melanoma recall | 0.559 |

**Not-a-skin-photo check** (`training_output_8class/skin_check_report.txt`): all 80 held-out skin photos were accepted, and 98.5% of 1,090 non-skin pictures were rejected.

**Version 2 (in progress, not used by the website yet):** `train_8class_v2.ipynb` trains EfficientNetB3 at 300 px. Training stopped after 21 of 25 planned epochs because the free Colab GPU limit ran out. Its **preliminary** test results, from one view per photo, are accuracy 0.763, balanced accuracy 0.576 and macro F1 0.595. Melanoma recall was lower than version 1 (0.512). See `training_output_8class_v2/preliminary/`. Final numbers will come from the notebook's full evaluation.

## Project structure

```
main.py                       FastAPI backend: login, /predict, /predict/live, history, admin
make_admin.py                 Make an account an admin, list users or reset a password
src/                          React frontend (pages, components, chat assistant, camera)
training_output_8class/       Model used by the website, its info and the skin-photo check data
train_8class.ipynb            Training notebook for the 8-disease model (Colab)
train_8class_v2.ipynb         Version 2 training notebook (EfficientNetB3, 300 px)
train_gpu.ipynb, train_*.py   Earlier training scripts (ResNet50, 7-class)
training_output*/             Training histories, metrics and charts of earlier runs
report_figures/               Architecture and flow diagrams for the report
server/                       Earlier Express backend (not used any more)
```

**Not in this repository:**
- The training images. Download ISIC 2019 from [challenge.isic-archive.com/data](https://challenge.isic-archive.com/data/).
- Photos uploaded to the site, and `.env`.
- Older model files. Most are over GitHub's 100 MB file limit.
- `venv/` and `node_modules/`, which are recreated by the setup steps below.

## Running it on your computer (Windows)

You need [Python 3.11](https://www.python.org/downloads/), [Node.js 18+](https://nodejs.org/) and [MongoDB Community Server](https://www.mongodb.com/try/download/community), running on `localhost:27017`.

**1. Backend** (in the project folder):

```powershell
python -m venv venv
venv\Scripts\pip install -r requirements.txt
copy .env.example .env      # then put your own long random text after SKINVISION_JWT_SECRET=
venv\Scripts\python -m uvicorn main:app --reload --port 8000
```

**2. Frontend** (in a second terminal, same folder):

```powershell
npm install
npm run dev
```

Open http://localhost:5173.

**3. Admin account:** sign up on the site, then run:

```powershell
venv\Scripts\python make_admin.py you@example.com
```

**Opening it on a phone:** run `npm run phone`, which builds the site and serves it on port 5173. Then in VS Code open **Ports → Forward a Port → 5173** and open the forwarded https link on the phone. The camera needs https, which the forwarded link provides.

## Author

Shashwat Raj Khanal, BSc (Hons) Information Technology, LBEF Campus (Asia Pacific University), Kathmandu, Nepal.
