"""Smart Dermatology: manage admin accounts in the local MongoDB (melanoma_db.users).

Run from F:\\MelanomaProject\\project with MongoDB running:

  venv\\Scripts\\python make_admin.py --list                       show every account and who is admin
  venv\\Scripts\\python make_admin.py you@example.com              make that account an admin
  venv\\Scripts\\python make_admin.py you@example.com --new-password   also set a new password (typed hidden)
  venv\\Scripts\\python make_admin.py you@example.com --remove     take admin rights away

After a change, log out of the website and log in again so the Admin link appears.
"""
import argparse
import getpass
import sys

from passlib.hash import bcrypt
from pymongo import MongoClient

parser = argparse.ArgumentParser(description="Manage Smart Dermatology admin accounts")
parser.add_argument("email", nargs="?", help="email address of an account that already exists")
parser.add_argument("--list", action="store_true", help="list all accounts")
parser.add_argument("--new-password", action="store_true", help="set a new password for the account")
parser.add_argument("--remove", action="store_true", help="remove admin rights instead of granting them")
args = parser.parse_args()

users = MongoClient("mongodb://localhost:27017/", serverSelectionTimeoutMS=5000)["melanoma_db"]["users"]
try:
    users.database.client.admin.command("ping")
except Exception as e:
    sys.exit(f"Cannot reach MongoDB on localhost:27017 ({e.__class__.__name__}). Start the MongoDB service first.")

if args.list or not args.email:
    rows = list(users.find({}, {"email": 1, "fullname": 1, "isAdmin": 1}).sort("email", 1))
    if not rows:
        print("No accounts yet. Sign up on the website first, then run this script with your email.")
    for u in rows:
        print(f"{'ADMIN' if u.get('isAdmin') else '     '}  {u.get('email', '?'):35s}  {u.get('fullname', '')}")
    if not args.email:
        sys.exit(0)

email = args.email.strip()
account = users.find_one({"email": email})
if account is None:
    sys.exit(f"No account with email {email}. Sign up on the website first (exact same email), then run this again.")

update = {"isAdmin": not args.remove}
if args.new_password:
    pw = getpass.getpass("New password (not shown): ")
    if len(pw) < 6:
        sys.exit("Password must be at least 6 characters. Nothing changed.")
    if pw != getpass.getpass("Type it again: "):
        sys.exit("The two passwords differ. Nothing changed.")
    update["password"] = bcrypt.hash(pw)

users.update_one({"_id": account["_id"]}, {"$set": update})
print(f"{email}: {'admin rights removed' if args.remove else 'is now an admin'}"
      f"{' and the password was changed' if args.new_password else ''}.")
print("Log out of the website and log in again, then open http://localhost:5173/admin")
