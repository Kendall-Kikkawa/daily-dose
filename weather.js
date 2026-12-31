// Live weather from Open-Meteo: free for personal use, no key needed.
// Only a city's rounded map position is sent, never anything you typed.

const FRESH_MS = 30 * 60000; // ask again after half an hour
const STALE_MS = 3 * 3600000; // hide anything older than this

// Weather codes are the WMO ones Open-Meteo uses.
export function describe(code) {
  if (code === 0) return { text: 'Clear', icon: 'clear' };
  if (code === 1) return { text: 'Mostly clear', icon: 'clear' };
  if (code === 2) return { text: 'Partly cloudy', icon: 'partly' };
  if (code === 3) return { text: 'Cloudy', icon: 'cloud' };
  if (code === 45 || code === 48) return { text: 'Foggy', icon: 'fog' };
  if (code >= 51 && code <= 57) return { text: 'Drizzle', icon: 'rain' };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { text: 'Rain', icon: 'rain' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { text: 'Snow', icon: 'snow' };
  if (code >= 95) return { text: 'Thunderstorm', icon: 'storm' };
  return { text: '', icon: 'cloud' };
}

export const isFresh = (w, now = Date.now()) => Boolean(w) && now - w.at < FRESH_MS;
export const isUsable = (w, now = Date.now()) => Boolean(w) && now - w.at < STALE_MS;

export async function fetchWeather([latitude, longitude], unit) {
  const query = new URLSearchParams({
    latitude, longitude, current: 'temperature_2m,weather_code,is_day', temperature_unit: unit,
  });
  const response = await fetch(`https://api.open-meteo.com/v1/forecast?${query}`);
  if (!response.ok) throw new Error(`Weather: ${response.status}`);
  const { current } = await response.json();
  if (!Number.isFinite(current?.temperature_2m)) throw new Error('Weather: no reading');
  return { at: Date.now(), temp: Math.round(current.temperature_2m), code: current.weather_code, light: current.is_day === 1 };
}
