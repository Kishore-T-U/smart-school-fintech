from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base

# Create a local SQLite database file named 'fintech_ledger.db'
SQLALCHEMY_DATABASE_URL = "sqlite:///./fintech_ledger.db"

# The engine is responsible for actually talking to the database
engine = create_engine(
    SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False}
)

# The SessionLocal will be used to create independent database sessions for each request
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# All our database models will inherit from this Base class
Base = declarative_base()

def get_db():
    """Dependency function to get a database session and close it automatically."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()