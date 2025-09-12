# Modified track.easterbunny.cc Codebase

This repository contains a modified version of the `track.easterbunny.cc` v5.5.1 codebase. The original project is an open-source Easter Bunny Tracker created by Owen.

This version has been specifically adapted to use free alternatives for services that were previously paid, making it more accessible for everyone to run their own tracker.

## Key Changes

*   **Mapping Library**: This version uses **Leaflet.js**, a leading open-source mapping library, instead of Google Maps. This removes the need for a Google Maps API key.
*   **Weather API**: The tracker has been updated to use the **OpenWeatherMap API** for weather data, which offers a generous free tier. This replaces the now-defunct Dark Sky API.
*   **Geolocation**: The tracker now uses the browser's built-in **Geolocation API** to estimate the user's location for arrival time calculations. This removes the need to set up and host a separate, custom Geo API service.

The goal of these changes is to provide a fully-featured Easter Bunny tracking experience that can be self-hosted with minimal cost and complexity.

## A Note on Code Quality

Like the original `track.easterbunny.cc` v5.5.1, this codebase is built on what the original author described as "spaghetti code". For now, the focus has been on swapping paid APIs for free alternatives, and the underlying code structure has been kept as-is.

# Getting Started

To get started with this modified tracker, you'll need:

*   A computer
*   A web server to host the files (like Apache or Nginx)
*   An **OpenWeatherMap API key** (a free key is sufficient).

## Setup Instructions

1.  **Download the Code**: Clone or download this repository to your local machine.

2.  **Get an API Key**:
    *   Sign up for a free account on [OpenWeatherMap](https://openweathermap.org/appid) to get your API key.

3.  **Configure the Tracker**:
    *   Open the `index.html` file.
    *   Find the line `var openWeatherMapApiKey = "YOUR_API_KEY_HERE";`.
    *   Replace `"YOUR_API_KEY_HERE"` with your actual OpenWeatherMap API key.

4.  **Deploy**:
    *   Upload the entire project folder to your web server.
    *   The tracker is a client-side application, so no special server-side configuration (like Python or WSGI) is needed to run it.

The repository includes the route from the 2026 tracker as an example. If you want to create your own route, you will need to use the [Route Compiler](https://gitlab.com/track-easterbunny-cc/route-compiler) tool from the original project.

# Licensing

This project is licensed under the **GNU AGPL v3.0**, the same license as the original `track.easterbunny.cc`. This means if you modify this source code and make it publicly available, you must also distribute your modified source code under the same license. Please read the full `LICENSE.txt` file for more details.

# Original Project

For more information about the original `track.easterbunny.cc` project, its history, and related tools, please refer to the original project repositories and resources. This modified version focuses on providing a free-to-run alternative.
