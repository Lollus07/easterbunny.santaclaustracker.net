# easterbunny.santaclaustracker.net Version 2

This is the codebase for **easterbunny.santaclaustracker.net Version 2**. 

*Please note: This tracker is an independent fork and is based on the original **track.easterbunny.cc Version 7.1.7**. I am not the original creator of TEBCC.*

## What's new in this version?
One of the biggest hurdles of the original tracker was the reliance on paid APIs, which made bootstrapping a new instance expensive and time-consuming. 

In this version, **all major paid dependencies have been replaced with free alternatives:**
* **Maps:** The tracker now uses **Leaflet** with free map providers (like Esri and CARTO). No more Google Maps API keys.
* **Weather:** We have integrated **Open-Meteo**, providing free weather data without an Apple WeatherKit account.
* **Voice Synth (TTS):** Stop pronunciations now use pre-recorded files, removing the need for a live AWS Polly API key for users.
* **Geolocation:** Reverse geocoding now uses **OpenStreetMap Nominatim**, removing the dependency on the Google Maps Geocoding API.

Thanks to these changes, you can now get a basic copy of the tracker running in **under 15 minutes** without worrying about billing accounts.

---

## What you'll need to get started

While many features are now 100% free, this tracker is still a complex application with a lot of moving parts (JavaScript, React, Python). Some legacy compiler features may still reference original providers if you choose to use the old Python scripts.

Here's a non-comprehensive list of what you'll need:
* **Node.js 18** & a recent version of npm on your system.
* **Python 3.8** or higher with pip installed.
* Somewhere to host the static files (e.g., an Ubuntu VPS running Apache2, or even static hosts like GitHub Pages).
* *(Optional)* A custom Geo API instance if you want arrival time estimations to work fully across all environments.

## Setting up the tracker
Here's a quick guide to getting started:

1. Run `npm install` in the base directory to install the frontend dependencies.
2. Run `pip3 install -r requirements.txt` in the `compiler` directory AND the `WeatherKitProvider` directory (if you plan on running the compiler).
3. If serving locally, run `npm run start` to spin up a local development server. 

## Build & serve the tracker
If you're serving non-locally, generally speaking, these are the steps you have to follow:
1. Run `python3 compile.py` inside the `compiler` folder to get a `route.json` file. Routes go at `/public/static/routes/` or `/build/static/routes/`.
2. Run `npm run build` to build the static tracker application. Builds take about a minute or two.
3. In the `build/` folder, ensure your `route.json` is located in `/static/routes/route.json`.
4. Upload the `build/` directory anywhere that can serve static HTML/JS/CSS files.

*Note: For the Geo API to function without CORS issues, you will likely need to set up your own instance as described in the original project's documentation. If you skip this, arrival estimates may not work.*

## License
Following the original project's licensing, easterbunny.santaclaustracker.net Version 2 and its components are licensed under the **GNU AGPL v3 license**. This is a strong copyleft license ensuring that any modifications made to the codebase must be open-sourced and shared if the tracker is publicly hosted or distributed. 

This ensures the codebase remains open and free for everyone to enjoy.