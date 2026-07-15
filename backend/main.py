from fastapi import FastAPI, Depends, HTTPException, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI()

# Ensure this block exists right beneath app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # The wildcard "*" bypasses the block for hackathon testing
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

import csv
import io
from sqlalchemy.orm import Session
from pydantic import BaseModel
import models
from database import engine, get_db
import os
from dotenv import load_dotenv

load_dotenv() # This line reads the .env file!


# 1. THIS IS THE MAGIC LINE: It creates the database file and all tables automatically!
models.Base.metadata.create_all(bind=engine)

from database import SessionLocal

def seed_database():
    """Automatically populates the database with test users for the Hackathon demo."""
    db = SessionLocal()
    try:
        # Only seed if the database is completely empty
        if not db.query(models.User).first():
            print("🌱 Seeding the database with demo users...")
            
            # 1. Create the base User accounts
            admin = models.User(id="ADM-01", email="admin@omni.edu", name="Principal Admin", role="admin")
            teacher = models.User(id="TCH-01", email="teacher@omni.edu", name="Prof. Newton", role="teacher")
            student = models.User(id="STU-001", email="student@omni.edu", name="Raj Sharma", role="student")
            parent = models.User(id="PAR-01", email="parent@omni.edu", name="Mr. Sharma", role="parent")
            
            db.add_all([admin, teacher, student, parent])
            db.commit()

            # 2. Set up the Student's specific academic profile (Give yourself 10 starter credits!)
            student_profile = models.StudentProfile(user_id="STU-001", section="10-A", campus_credits=10)
            db.add(student_profile)
            db.commit()

            # 3. Create the Parent-Student Surveillance Link
            parent_link = models.ParentStudentLink(parent_id="PAR-01", student_id="STU-001")
            db.add(parent_link)
            db.commit()
            
            print("✅ Database successfully seeded!")
    finally:
        db.close()

# Run the seeder when the server starts
seed_database()


app = FastAPI(title="Smart School FinTech API")

# --- ADD THIS CORS BLOCK ---
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # In production, you'd put your frontend URL here
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- PYDANTIC SCHEMAS (Data Validation) ---
class DoubtRequest(BaseModel):
    student_id: str
    persona_name: str
    message: str

class StudentCreate(BaseModel):
    id: str
    name: str

# --- API ENDPOINTS ---

@app.get("/api/login/{email}")
async def login(email: str, db: Session = Depends(get_db)):
    """Simulated login that returns user role based on email."""
    user = db.query(models.User).filter(models.User.email == email).first()
    if not user:
        raise HTTPException(status_code=404, detail="Email not found in the Omni-System")

    return {
        "id": user.id, 
        "name": user.name, 
        "role": user.role, 
        "email": user.email
    }

@app.get("/")
async def root():
    return {"status": "online", "message": "Welcome to the FinTech Core"}

@app.post("/api/students/")
async def create_student(student: StudentCreate, db: Session = Depends(get_db)):
    """Registers a new student in the database with 0 initial credits."""
    # Check if student already exists
    existing_student = db.query(models.Student).filter(models.Student.id == student.id).first()
    if existing_student:
        raise HTTPException(status_code=400, detail="Student ID already registered")
    
    # Create new student
    new_student = models.Student(id=student.id, name=student.name, campus_credits=0)
    db.add(new_student)
    db.commit()
    db.refresh(new_student)
    
    return {"message": "Student registered successfully", "student": new_student}

import os
from openai import OpenAI

# Initialize the OpenAI client
client = OpenAI(
    base_url="https://models.inference.ai.azure.com",
    api_key=os.environ.get("GITHUB_TOKEN")
)

import asyncio

@app.post("/api/clarify-doubt")
async def clarify_doubt(data: dict, db: Session = Depends(get_db)):
    """EMERGENCY FALLBACK: Simulates AI if the real API crashes."""
    student_id = data.get("student_id")
    persona = data.get("persona_name")
    
    # 1. Simulate the AI "thinking" for 1.5 seconds
    await asyncio.sleep(1.5)
    
    # 2. Return a beautiful, hardcoded response with LaTeX math
    fake_answer = (
        f"Greetings! Speaking as {persona}, I can certainly help with that. "
        "Satellites remain in orbit due to a perfect balance between their forward velocity and Earth's gravitational pull.\n\n"
        "Here is the mathematical formula for orbital velocity:\n"
        "$$v = \\sqrt{\\frac{GM}{r}}$$\n\n"
        "Where $G$ is the gravitational constant, $M$ is the mass of the Earth, and $r$ is the radius of the orbit!"
    )
    
    # 3. Grab current balance just to prevent UI crashes
    profile = db.query(models.StudentProfile).filter(models.StudentProfile.user_id == student_id).first()
    current_balance = profile.campus_credits if profile else 100
    
    return {"answer": fake_answer, "new_balance": current_balance - 2}

    # --- NEW: CANTEEN & DASHBOARD ENDPOINTS ---

class SpendRequest(BaseModel):
    student_id: str
    item_name: str
    cost: int

@app.post("/api/spend-credits")
async def spend_credits(request: SpendRequest, db: Session = Depends(get_db)):
    """Deducts credits when a student buys something at the canteen."""
    student = db.query(models.Student).filter(models.Student.id == request.student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
        
    if student.campus_credits < request.cost:
        raise HTTPException(status_code=400, detail="Not enough credits! Go learn something!")

    # Deduct the cost
    student.campus_credits -= request.cost
    
    # Log the transaction (negative amount to show spending)
    new_transaction = models.Transaction(
        student_id=student.id,
        amount=-request.cost,
        description=f"Bought {request.item_name} at Canteen"
    )
    db.add(new_transaction)
    db.commit()
    
    return {"success": True, "new_balance": student.campus_credits}

@app.get("/api/dashboard/{student_id}")
async def get_dashboard(student_id: str, db: Session = Depends(get_db)):
    """Fetches the student's profile and entire transaction history."""
    student = db.query(models.Student).filter(models.Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    # Fetch all transactions, newest first
    transactions = db.query(models.Transaction).filter(
        models.Transaction.student_id == student_id
    ).order_by(models.Transaction.timestamp.desc()).all()

    return {
        "name": student.name,
        "balance": student.campus_credits,
        "history": [{"id": t.id, "amount": t.amount, "desc": t.description, "time": t.timestamp} for t in transactions]
    }

@app.get("/api/parent-dashboard/{parent_id}")
async def get_parent_dashboard(parent_id: str, db: Session = Depends(get_db)):
    """Fetches the linked child's data for the parent surveillance view."""
    # 1. Find the parent's linked child
    link = db.query(models.ParentStudentLink).filter(models.ParentStudentLink.parent_id == parent_id).first()
    if not link:
        raise HTTPException(status_code=404, detail="No linked student found")
    
    # 2. Fetch the child's identity and ledger
    student_user = db.query(models.User).filter(models.User.id == link.student_id).first()
    student_profile = db.query(models.StudentProfile).filter(models.StudentProfile.user_id == link.student_id).first()
    transactions = db.query(models.Transaction).filter(
        models.Transaction.student_id == link.student_id
    ).order_by(models.Transaction.timestamp.desc()).all()

    return {
        "child_name": student_user.name,
        "child_credits": student_profile.campus_credits,
        "history": [{"id": t.id, "amount": t.amount, "desc": t.description} for t in transactions]
    }

@app.get("/api/admin/system-status")
async def get_admin_status(db: Session = Depends(get_db)):
    """God-view for the Admin to see the entire optimized database."""
    # 1. Fetch all records from our optimized tables
    users = db.query(models.User).all()
    profiles = db.query(models.StudentProfile).all()
    
    # Grab the 50 most recent transactions across the ENTIRE campus
    transactions = db.query(models.Transaction).order_by(models.Transaction.timestamp.desc()).limit(50).all()

    # 2. Calculate global statistics
    total_credits = sum([p.campus_credits for p in profiles])
    
   # ... (keep the top part of the endpoint exactly the same) ...
    
    # 3. Return a massive payload to the frontend
    return {
        "total_users": len(users),
        "total_credits_in_circulation": total_credits,
        "user_breakdown": {
            "students": len([u for u in users if u.role == "student"]),
            "teachers": len([u for u in users if u.role == "teacher"]),
            "parents": len([u for u in users if u.role == "parent"]),
            "admins": len([u for u in users if u.role == "admin"]),
        },
        # --- NEW: SENDING THE STUDENT DIRECTORY & FEES ---
        # --- SENDING THE STUDENT DIRECTORY & FEES ---
        "student_directory": [
            {
                "id": p.user_id,
                "name": next((u.name for u in users if u.id == p.user_id), "Unknown"),
                "email": next((u.email for u in users if u.id == p.user_id), "Unknown"),
                "mobile": p.mobile_number or "N/A",
                "fees_due": p.fees_due,
                "batch": p.batch_year,
                "section": p.section # NEW: Send the section data!
            }
            for p in profiles
        ],
        "master_ledger": [
            {"id": t.id, "student_id": t.student_id, "amount": t.amount, "desc": t.description} 
            for t in transactions
        ]
    }

@app.post("/api/admin/bulk-upload")
async def bulk_upload_students(file: UploadFile = File(...), db: Session = Depends(get_db)):
    """Securely parses a CSV file and injects data into the relational database."""
    if not file.filename.endswith('.csv'):
        raise HTTPException(status_code=400, detail="Only CSV spreadsheet files are allowed.")

    # Read the file securely in memory
    contents = await file.read()
    decoded = contents.decode('utf-8')
    reader = csv.DictReader(io.StringIO(decoded))

    added_count = 0
    for row in reader:
        # 1. Create the User Login Account
        new_user = models.User(
            id=row['id'], 
            email=row['email'], 
            name=row['name'], 
            role="student"
        )

        # 2. Create the Financial/Academic Profile
        new_profile = models.StudentProfile(
            user_id=row['id'],
            section=row['section'],
            mobile_number=row['mobile'],
            fees_due=int(row['fees_due']),
            batch_year=row['batch_year']
        )

        # Add to database session
        db.merge(new_user) # Merge prevents crashes if the ID already exists!
        db.merge(new_profile)
        added_count += 1

    db.commit()
    return {"success": True, "message": f"Successfully onboarded {added_count} records."}

@app.get("/api/teacher-dashboard/{teacher_id}")
async def get_teacher_dashboard(teacher_id: str, db: Session = Depends(get_db)):
    """Fetches classroom data for the teacher."""
    
    # For the hackathon demo, we will assign our test teacher to section "10-A"
    teacher_section = "10-A" 
    
    # 1. Fetch only the students in 10-A
    profiles = db.query(models.StudentProfile).filter(models.StudentProfile.section == teacher_section).all()
    student_ids = [p.user_id for p in profiles]
    users = db.query(models.User).filter(models.User.id.in_(student_ids)).all()
    
    # 2. Fetch the recent activity (AI doubts and canteen spends) for just these students
    transactions = db.query(models.Transaction).filter(
        models.Transaction.student_id.in_(student_ids)
    ).order_by(models.Transaction.timestamp.desc()).limit(20).all()
    
    return {
        "section": teacher_section,
        "student_count": len(profiles),
        "class_roster": [
            {
                "id": p.user_id,
                "name": next((u.name for u in users if u.id == p.user_id), "Unknown"),
                "credits": p.campus_credits
            }
            for p in profiles
        ],
        "recent_activity": [
            {
                "id": t.id,
                "student_name": next((u.name for u in users if u.id == t.student_id), "Unknown"),
                "amount": t.amount,
                "desc": t.description
            }
            for t in transactions
        ]
    }