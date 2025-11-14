from flask import Flask, request, jsonify
import requests
from flask_cors import CORS

app = Flask(__name__)
CORS(app)

@app.route("/weather")
def get_weather():
    city = request.args.get("city")
    if not city:
        return jsonify({"error": "City is required"}), 400

    # Get latitude & longitude (no API key needed)
    geo_url = f"https://geocoding-api.open-meteo.com/v1/search?name={city}&count=1"
    geo_res = requests.get(geo_url).json()

    if "results" not in geo_res:
        return jsonify({"error": "City not found"}), 404

    lat = geo_res["results"][0]["latitude"]
    lon = geo_res["results"][0]["longitude"]

    # Fetch 7-day forecast + current weather
    weather_url = (
        f"https://api.open-meteo.com/v1/forecast?"
        f"latitude={lat}&longitude={lon}"
        f"&current_weather=true&daily=temperature_2m_max,temperature_2m_min"
        f"&timezone=auto"
    )
    weather_res = requests.get(weather_url).json()

    return jsonify({
        "city": city,
        "latitude": lat,
        "longitude": lon,
        "temperature": weather_res["current_weather"]["temperature"],
        "windspeed": weather_res["current_weather"]["windspeed"],
        "time": weather_res["current_weather"]["time"],
        "daily": weather_res["daily"]
    })

@app.route("/health")
def health():
    return {"status": "ok"}

if __name__ == "__main__":
    app.run(debug=True)
