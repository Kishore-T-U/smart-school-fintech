from sqlalchemy import Column, Integer, String, ForeignKey, DateTime
from sqlalchemy.orm import relationship
from datetime import datetime
from database import Base

# 1. THE MASTER USER TABLE (Handles Login & Roles)
class User(Base):
    __tablename__ = "users"

    id = Column(String, primary_key=True, index=True) # e.g., "USR-100"
    email = Column(String, unique=True, index=True)
    name = Column(String)
    role = Column(String) # Roles: "admin", "teacher", "student", "parent"

    # Link to student data (if this user happens to be a student)
    student_profile = relationship("StudentProfile", back_populates="user", uselist=False)

# 2. THE STUDENT LEDGER (Academic & Financial Data)
class StudentProfile(Base):
    __tablename__ = "student_profiles"

    user_id = Column(String, ForeignKey("users.id"), primary_key=True)
    section = Column(String) 
    campus_credits = Column(Integer, default=0)
    
    # --- NEW: ERP DATA COLUMNS ---
    mobile_number = Column(String, nullable=True)
    fees_due = Column(Integer, default=0) # 0 means fully paid
    batch_year = Column(String, default="2026") # To track past vs current students

    user = relationship("User", back_populates="student_profile")
    transactions = relationship("Transaction", back_populates="student")
    parent_links = relationship("ParentStudentLink", back_populates="student")

    
# 3. THE PARENT-STUDENT BRIDGE (Surveillance & Fee Tracking)
class ParentStudentLink(Base):
    __tablename__ = "parent_student_links"

    id = Column(Integer, primary_key=True, index=True)
    parent_id = Column(String, ForeignKey("users.id")) # Links to the Parent's User account
    student_id = Column(String, ForeignKey("student_profiles.user_id")) # Links to the Child

    student = relationship("StudentProfile", back_populates="parent_links")

# 4. THE UNIFIED TRANSACTION LEDGER
class Transaction(Base):
    __tablename__ = "transactions"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(String, ForeignKey("student_profiles.user_id"))
    amount = Column(Integer)
    description = Column(String)
    tx_type = Column(String) # e.g., "AI_REWARD", "CANTEEN_SPEND", "FEE_PAYMENT"
    timestamp = Column(DateTime, default=datetime.utcnow)

    student = relationship("StudentProfile", back_populates="transactions")