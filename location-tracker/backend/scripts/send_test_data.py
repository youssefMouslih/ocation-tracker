import requests
import random
from datetime import datetime, timedelta
import time

# Configuration
API_URL = "http://localhost:8000/api/locations/"
DEVICE_ID = "test-device-1"
NUM_POINTS = 10  # Number of test points to generate

# Generate test data points
def generate_test_data():
    # Start from current time
    now = datetime.utcnow()
    
    # Starting point (e.g., London)
    lat, lng = 51.5074, -0.1278
    
    for i in range(NUM_POINTS):
        # Add some randomness to the coordinates
        lat += random.uniform(-0.01, 0.01)
        lng += random.uniform(-0.01, 0.01)
        
        # Create timestamp (spread over the last hour)
        timestamp = now - timedelta(minutes=random.randint(0, 60))
        
        yield {
            "device_id": DEVICE_ID,
            "latitude": lat,
            "longitude": lng,
            "timestamp": timestamp.isoformat() + "Z"
        }
        
        # Small delay between requests
        time.sleep(0.5)

def send_test_data():
    print(f"Sending {NUM_POINTS} test location points to {API_URL}")
    
    for i, location in enumerate(generate_test_data(), 1):
        try:
            response = requests.post(API_URL, json=location)
            response.raise_for_status()
            print(f"Sent point {i}/{NUM_POINTS}: {location}")
        except requests.exceptions.RequestException as e:
            print(f"Error sending point {i}: {e}")
    
    print("Test data sent successfully!")

if __name__ == "__main__":
    send_test_data()
