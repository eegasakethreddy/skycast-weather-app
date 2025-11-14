import { useState, useEffect, useRef, useMemo } from "react";
import "./App.css";

/* Helpers */
function formatDay(dateStr) {
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  } catch {
    return dateStr;
  }
}

/* small SVG icons - unchanged */
function WeatherSVG({ variant = "sun" }) {
  if (variant === "sun") {
    return (
      <svg className="svg-icon" viewBox="0 0 64 64" aria-hidden>
        <circle cx="32" cy="32" r="12" fill="currentColor"/>
        <g stroke="currentColor" strokeWidth="3" strokeLinecap="round">
          <line x1="32" y1="4" x2="32" y2="14"/>
          <line x1="32" y1="50" x2="32" y2="60"/>
          <line x1="4" y1="32" x2="14" y2="32"/>
          <line x1="50" y1="32" x2="60" y2="32"/>
          <line x1="10" y1="10" x2="18" y2="18"/>
          <line x1="46" y1="46" x2="54" y2="54"/>
          <line x1="10" y1="54" x2="18" y2="46"/>
          <line x1="46" y1="18" x2="54" y2="10"/>
        </g>
      </svg>
    );
  }
  if (variant === "cloud") {
    return (
      <svg className="svg-icon" viewBox="0 0 64 64" aria-hidden>
        <g fill="currentColor">
          <ellipse cx="36" cy="36" rx="18" ry="10"/>
          <ellipse cx="24" cy="32" rx="10" ry="7"/>
          <ellipse cx="44" cy="28" rx="8" ry="6"/>
        </g>
      </svg>
    );
  }
  if (variant === "snow") {
    return (
      <svg className="svg-icon" viewBox="0 0 64 64" aria-hidden>
        <g fill="currentColor" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
          <circle cx="32" cy="20" r="7"/>
          <g transform="translate(32,42)">
            <line y1="-2" y2="10"/>
            <line x1="-6" y1="4" x2="6" y2="4"/>
            <line x1="-4" y1="-1" x2="4" y2="7"/>
          </g>
        </g>
      </svg>
    );
  }
  return null;
}

function iconVariantFromTemp(t) {
  if (t >= 30) return "sun";
  if (t >= 18) return "cloud";
  return "snow";
}

/* Debounce hook */
function useDebounced(value, delay = 300) {
  const [deb, setDeb] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDeb(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return deb;
}

export default function App() {
  const [city, setCity] = useState("");
  const [weather, setWeather] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Suggestions state
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1); // for keyboard nav
  const inputRef = useRef(null);

  const canSearch = city.trim().length > 0 && !loading;
  const debouncedCity = useDebounced(city, 300);

  useEffect(() => {
    // when debouncedCity changes, fetch suggestions (if non-empty)
    if (!debouncedCity || debouncedCity.trim().length < 2) {
      setSuggestions([]);
      setShowSuggestions(false);
      setActiveIndex(-1);
      return;
    }

    let mounted = true;
    const q = encodeURIComponent(debouncedCity);
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${q}&count=6&language=en`;

    (async () => {
      try {
        const res = await fetch(url);
        const data = await res.json();
        if (!mounted) return;
        if (data && data.results && data.results.length > 0) {
          // map to friendly display
          const items = data.results.map((r) => ({
            name: r.name,
            admin1: r.admin1 || "",
            country: r.country || "",
            latitude: r.latitude,
            longitude: r.longitude,
            display: `${r.name}${r.admin1 ? ", " + r.admin1 : ""}${r.country ? ", " + r.country : ""}`
          }));
          setSuggestions(items);
          setShowSuggestions(true);
          setActiveIndex(-1);
        } else {
          setSuggestions([]);
          setShowSuggestions(false);
        }
      } catch (e) {
        setSuggestions([]);
        setShowSuggestions(false);
      }
    })();

    return () => { mounted = false; };
  }, [debouncedCity]);

  useEffect(() => {
    // close suggestions when clicking outside
    function onDoc(e) {
      if (!inputRef.current) return;
      if (!inputRef.current.contains(e.target)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener("click", onDoc);
    return () => document.removeEventListener("click", onDoc);
  }, []);

  function chooseSuggestion(item) {
    // item = { display, latitude, longitude, name }
    setCity(item.display);
    setShowSuggestions(false);
    setSuggestions([]);
    // fetch weather by name (existing backend endpoint expects 'city', we keep it simple)
    fetchWeather(item.name);
  }

  async function fetchWeather(forCity = city) {
    if (!forCity) return;
    setError("");
    setLoading(true);
    setWeather(null);
    setShowSuggestions(false);
    try {
      const res = await fetch(`https://skycast-weather-app.onrender.com/weather?city=${encodeURIComponent(forCity)}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Server ${res.status}`);
      }
      const data = await res.json();
      setWeather(data);
    } catch (err) {
      setError(err.message || "Unable to fetch weather.");
    } finally {
      setLoading(false);
    }
  }

  async function useMyLocation() {
    setError("");
    if (!navigator.geolocation) {
      setError("Geolocation not supported.");
      return;
    }
    setLoading(true);
    setWeather(null);
    navigator.geolocation.getCurrentPosition(async (pos) => {
      try {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true&daily=temperature_2m_max,temperature_2m_min&timezone=auto`;
        const r = await fetch(url);
        const d = await r.json();
        setWeather({
          city: "Your location",
          latitude: lat,
          longitude: lon,
          temperature: d.current_weather.temperature,
          windspeed: d.current_weather.windspeed,
          time: d.current_weather.time,
          daily: d.daily,
        });
      } catch (e) {
        setError("Location weather failed.");
      } finally {
        setLoading(false);
      }
    }, (err) => {
      setLoading(false);
      setError("Location permission denied or unavailable.");
    });
  }

  // keyboard nav for suggestions
  function onInputKey(e) {
    if (showSuggestions && suggestions.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((i) => Math.min(i + 1, suggestions.length - 1));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((i) => Math.max(i - 1, 0));
        return;
      }
      if (e.key === "Enter") {
        if (activeIndex >= 0 && suggestions[activeIndex]) {
          e.preventDefault();
          chooseSuggestion(suggestions[activeIndex]);
          return;
        }
        // else normal search
        fetchWeather();
      }
      if (e.key === "Escape") {
        setShowSuggestions(false);
      }
    } else {
      if (e.key === "Enter" && city.trim()) {
        fetchWeather();
      }
    }
  }

  const variant = useMemo(() => (weather ? iconVariantFromTemp(weather.temperature) : "sun"), [weather]);

  return (
    <div className={`app-root ${weather ? (weather.temperature >= 30 ? "bg-warm" : weather.temperature >= 18 ? "bg-mild" : "bg-cool") : "bg-default"}`}>
      <main className="main-wrap">
        <header className="top">
          <div className="brand">
            <div className="logo"></div>
            <div>
              <h1>SkyCast</h1>
              <div className="tag">Friendly, fast, accurate</div>
            </div>
          </div>

          <div className="controls" ref={inputRef}>
            <input
              aria-label="City"
              placeholder="Search city (e.g. Hyderabad)"
              value={city}
              onChange={(e) => { setCity(e.target.value); setShowSuggestions(true); }}
              onKeyDown={onInputKey}
              disabled={loading}
              autoComplete="off"
            />
            <button className="btn primary" onClick={() => fetchWeather()} disabled={!canSearch}>
              {loading ? "Searching" : "Search"}
            </button>
            <button className="btn ghost" onClick={useMyLocation} disabled={loading}>
               Me
            </button>

            {showSuggestions && suggestions.length > 0 && (
              <ul className="suggestions" role="listbox">
                {suggestions.map((s, idx) => (
                  <li
                    key={`${s.name}-${s.latitude}-${s.longitude}-${idx}`}
                    className={idx === activeIndex ? "active" : ""}
                    role="option"
                    aria-selected={idx === activeIndex}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onMouseDown={(e) => { e.preventDefault(); chooseSuggestion(s); }} /* use mousedown to avoid blur before click */
                  >
                    <div className="s-name">{s.name}</div>
                    <div className="s-sub">{s.admin1 ? s.admin1 + ", " : ""}{s.country}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </header>

        {error && <div className="notice error"> {error}</div>}

        {!weather && !loading && !error && (
          <section className="hero">
            <div className="hero-card">
              <h2>Get a quick weather check</h2>
              <p>Type a city or use <strong> Me</strong>. Try the quick buttons below.</p>
              <div className="quick">
                <button onClick={() => { setCity("Hyderabad"); fetchWeather("Hyderabad"); }}>Hyderabad</button>
                <button onClick={() => { setCity("Delhi"); fetchWeather("Delhi"); }}>Delhi</button>
                <button onClick={() => { setCity("Mumbai"); fetchWeather("Mumbai"); }}>Mumbai</button>
                <button onClick={() => { setCity("London"); fetchWeather("London"); }}>London</button>
              </div>
            </div>
          </section>
        )}

        {loading && (
          <div className="loader-wrap">
            <div className="spinner" />
            <div className="loader-text">Fetching latest weather</div>
          </div>
        )}

        {weather && (
          <section className="card-area" role="region" aria-label="Weather information">
            <article className="weather-card">
              <div className="left">
                <div className="place">
                  <div className="city">{weather.city}</div>
                  <div className="meta">{weather.latitude ? `${weather.latitude.toFixed(2)}, ${weather.longitude.toFixed(2)}` : ""}</div>
                  <div className="meta small">{weather.time ? new Date(weather.time).toLocaleString() : ""}</div>
                </div>

                <div className="extras">
                  <div>Wind <span className="val">{weather.windspeed} km/h</span></div>
                </div>
              </div>

              <div className="right">
                <div className="icon-wrap">
                  <div className="icon-bg"><WeatherSVG variant={variant} /></div>
                </div>
                <div className="temp">{Math.round(weather.temperature)}C</div>
              </div>
            </article>

            {weather.daily && (
              <div className="forecast">
                <h3>7-day</h3>
                <div className="forecast-row">
                  {weather.daily.time.map((d, i) => (
                    <div className="day" key={d}>
                      <div className="dname">{formatDay(d)}</div>
                      <div className="dhi"> {Math.round(weather.daily.temperature_2m_max[i])}</div>
                      <div className="dlo"> {Math.round(weather.daily.temperature_2m_min[i])}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        <footer className="footer"></footer>
      </main>
    </div>
  );
}
function getTempClass(temp) {
  if (temp <= 10) return "temp-cold";
  if (temp <= 20) return "temp-cool";
  if (temp <= 30) return "temp-warm";
  return "temp-hot";
}
import logo from "./assets/logo.svg";
