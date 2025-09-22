from fastapi import FastAPI, HTTPException, Depends, status
from fastapi.middleware.cors import CORSMiddleware
from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel
from sqlalchemy.orm import Session
import os
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

app = FastAPI(title="Location Tracker API",
             description="API for tracking device locations",
             version="1.0.0")

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, replace with your frontend URL
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Database setup
from sqlalchemy import create_engine, Column, Integer, String, Float, DateTime, func
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker

DATABASE_URL = os.getenv("DATABASE_URL")
# Default to local SQLite for easy local development
if not DATABASE_URL:
    DATABASE_URL = "sqlite:///./location_tracker.db"

# For SQLite, need check_same_thread=False
connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(DATABASE_URL, connect_args=connect_args)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

# Database models
class Location(Base):
    __tablename__ = "locations"
    
    id = Column(Integer, primary_key=True, index=True)
    device_id = Column(String, index=True, nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    timestamp = Column(DateTime(timezone=True), default=datetime.utcnow, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

# Create tables
Base.metadata.create_all(bind=engine)

# Pydantic models
class LocationBase(BaseModel):
    latitude: float
    longitude: float
    device_id: str
    timestamp: Optional[datetime] = None

class LocationCreate(LocationBase):
    pass

class LocationResponse(LocationBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True

# Database dependency
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

# API endpoints
@app.post("/api/locations/", response_model=LocationResponse, status_code=status.HTTP_201_CREATED)
def create_location(location: LocationCreate, db: Session = Depends(get_db)):
    """
    Create a new location entry
    """
    db_location = Location(**location.dict())
    db.add(db_location)
    db.commit()
    db.refresh(db_location)
    return db_location

@app.get("/api/locations/", response_model=List[LocationResponse])
def get_locations(
    device_id: Optional[str] = None,
    start_date: Optional[str] = None,  # accept YYYY-MM-DD from UI
    end_date: Optional[str] = None,
    limit: int = 1000,
    db: Session = Depends(get_db)
):
    """
    Get location history with optional filtering by device_id and date range
    """
    query = db.query(Location)
    
    if device_id:
        query = query.filter(Location.device_id == device_id)
    # Parse simple YYYY-MM-DD strings to datetimes spanning the day
    from datetime import datetime as dt, timezone
    if start_date:
        try:
            if len(start_date) == 10:
                start_dt = dt.strptime(start_date, "%Y-%m-%d").replace(tzinfo=timezone.utc)
            else:
                start_dt = dt.fromisoformat(start_date)
            query = query.filter(Location.timestamp >= start_dt)
        except Exception:
            pass
    if end_date:
        try:
            if len(end_date) == 10:
                # end of the day
                end_dt = dt.strptime(end_date, "%Y-%m-%d").replace(tzinfo=timezone.utc)
                end_dt = end_dt.replace(hour=23, minute=59, second=59)
            else:
                end_dt = dt.fromisoformat(end_date)
            query = query.filter(Location.timestamp <= end_dt)
        except Exception:
            pass
    
    return query.order_by(Location.timestamp.desc()).limit(limit).all()

@app.get("/api/devices/")
def get_devices(db: Session = Depends(get_db)):
    """
    Get list of unique device IDs
    """
    devices = db.query(Location.device_id).distinct().all()
    return [device[0] for device in devices]

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
