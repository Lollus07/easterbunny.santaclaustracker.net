#!/usr/bin/env node
/**
 * TEBCC Route Compiler - Node.js version
 * Converts route.tsv into route.json without needing Python or any paid APIs.
 * All weather data is dry-run (20°C, Clear), no TZ/Wikipedia/GeoNames/Polly APIs called.
 * 
 * Usage: node compile_route.js
 * 
 * Reads: compiler/route.tsv
 * Writes: public/static/routes/route.json
 */

const fs = require('fs');
const path = require('path');

// Column constants (from constants.py)
const COLUMN_UNIXARRIVAL_ARRIVAL = 1;
const COLUMN_UNIXARRIVAL = 2;
const COLUMN_UNIXDEPARTURE = 3;
const COLUMN_CITY = 5;
const COLUMN_REGION = 6;
const COLUMN_COUNTRYCODE = 7;
const COLUMN_LOCALE = 8;
const COLUMN_BASKETSDELIVERED = 9;
const COLUMN_CARROTSEATEN = 10;
const COLUMN_LATITUDE = 11;
const COLUMN_LONGITUDE = 12;
const COLUMN_POPULATION = 13;
const COLUMN_POPULATIONYEAR = 14;
const COLUMN_ELEVATION = 15;
const COLUMN_TIMEZONE = 17;
const COLUMN_WIKIPEDIALINK = 18;
const COLUMN_WIKIPEDIADESCR = 19;

const PT_REGIONS = ["pt", "pt-s1", "pt-s2", "pt-s3"];

// Config - offset to make the route run NOW
const CONFIG_STARTTIME = 1680933600; // Original start time from config.ini

// Vincenty/Haversine distance calculation
function haversineDistance(lat1, lon1, lat2, lon2, miles = false) {
    const R_KM = 6371;
    const R_MI = 3958.8;
    const R = miles ? R_MI : R_KM;
    
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

// Parse TSV line handling quoted fields
function parseTSVLine(line) {
    const fields = [];
    let current = '';
    let inQuotes = false;
    
    for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') {
            if (inQuotes && i + 1 < line.length && line[i + 1] === '"') {
                current += '"';
                i++;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (char === '\t' && !inQuotes) {
            fields.push(current);
            current = '';
        } else {
            current += char;
        }
    }
    fields.push(current);
    return fields;
}

// WMO Weather Code to Weather Icons mapping
const WMO_TO_ICON = {
    0: { icon: "wi-night-clear", summary: "Clear sky" },
    1: { icon: "wi-night-clear", summary: "Mainly clear" },
    2: { icon: "wi-night-partly-cloudy", summary: "Partly cloudy" },
    3: { icon: "wi-cloud", summary: "Overcast" },
    45: { icon: "wi-fog", summary: "Fog" },
    48: { icon: "wi-fog", summary: "Depositing rime fog" },
    51: { icon: "wi-sprinkle", summary: "Light drizzle" },
    53: { icon: "wi-sprinkle", summary: "Moderate drizzle" },
    55: { icon: "wi-sprinkle", summary: "Dense drizzle" },
    61: { icon: "wi-rain", summary: "Slight rain" },
    63: { icon: "wi-rain", summary: "Moderate rain" },
    65: { icon: "wi-rain", summary: "Heavy rain" },
    66: { icon: "wi-rain-mix", summary: "Light freezing rain" },
    67: { icon: "wi-rain-mix", summary: "Heavy freezing rain" },
    71: { icon: "wi-snow", summary: "Slight snow" },
    73: { icon: "wi-snow", summary: "Moderate snow" },
    75: { icon: "wi-snow", summary: "Heavy snow" },
    77: { icon: "wi-snow", summary: "Snow grains" },
    80: { icon: "wi-showers", summary: "Slight rain showers" },
    81: { icon: "wi-showers", summary: "Moderate rain showers" },
    82: { icon: "wi-showers", summary: "Violent rain showers" },
    85: { icon: "wi-snow", summary: "Slight snow showers" },
    86: { icon: "wi-snow", summary: "Heavy snow showers" },
    95: { icon: "wi-thunderstorm", summary: "Thunderstorm" },
    96: { icon: "wi-thunderstorm", summary: "Thunderstorm with slight hail" },
    99: { icon: "wi-thunderstorm", summary: "Thunderstorm with heavy hail" }
};

function getWeatherFallback(lat) {
    // Estimate temperature from latitude (rough climate model)
    const absLat = Math.abs(lat);
    let tempC;
    if (absLat < 15) tempC = Math.round(25 + Math.random() * 5);       // Tropical
    else if (absLat < 30) tempC = Math.round(18 + Math.random() * 8);   // Subtropical
    else if (absLat < 50) tempC = Math.round(5 + Math.random() * 12);   // Temperate
    else if (absLat < 65) tempC = Math.round(-5 + Math.random() * 10);  // Subarctic
    else tempC = Math.round(-15 + Math.random() * 10);                   // Arctic
    return { tempC, tempF: Math.round(tempC * 9/5 + 32), summary: "Clear", icon: "wi-night-clear" };
}

async function fetchWeatherBatch(stops) {
    // Open-Meteo supports up to ~50 locations per request via comma-separated params
    const lats = stops.map(s => s.lat).join(',');
    const lngs = stops.map(s => s.lng).join(',');
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lngs}&current=temperature_2m,weather_code&timezone=auto`;
    
    const https = require('https');
    const http = require('http');
    
    return new Promise((resolve, reject) => {
        const get = url.startsWith('https') ? https.get : http.get;
        get(url, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                try {
                    resolve(JSON.parse(data));
                } catch(e) { reject(e); }
            });
        }).on('error', reject);
    });
}

async function fetchAllWeather(destinations) {
    const BATCH_SIZE = 40; // Stay under API limits
    const trackingStops = destinations.filter(s => !PT_REGIONS.includes(s.region) && s.city !== 'International Space Station' && s.lat !== 0);
    
    console.log(`\nFetching weather for ${trackingStops.length} stops from Open-Meteo (free, no key)...`);
    
    for (let b = 0; b < trackingStops.length; b += BATCH_SIZE) {
        const batch = trackingStops.slice(b, b + BATCH_SIZE);
        try {
            const resp = await fetchWeatherBatch(batch);
            // Open-Meteo returns an array when multiple locations are queried
            const results = Array.isArray(resp) ? resp : [resp];
            
            for (let j = 0; j < batch.length; j++) {
                const r = results[j];
                if (r && r.current) {
                    const code = r.current.weather_code;
                    const wmo = WMO_TO_ICON[code] || WMO_TO_ICON[0];
                    const tempC = Math.round(r.current.temperature_2m);
                    batch[j].weather = {
                        tempC: tempC,
                        tempF: Math.round(tempC * 9/5 + 32),
                        summary: wmo.summary,
                        icon: wmo.icon
                    };
                } else {
                    batch[j].weather = getWeatherFallback(batch[j].lat);
                }
            }
            process.stdout.write(`\r  Weather: ${Math.min(b + BATCH_SIZE, trackingStops.length)}/${trackingStops.length} stops...`);
        } catch (e) {
            console.warn(`\n  WARNING: Weather batch failed (${e.message}), using fallback for ${batch.length} stops`);
            batch.forEach(s => { s.weather = getWeatherFallback(s.lat); });
        }
        // Rate limit: wait 500ms between batches
        if (b + BATCH_SIZE < trackingStops.length) {
            await new Promise(r => setTimeout(r, 500));
        }
    }
    console.log('\n  Weather fetch complete!');
}

async function main() {
    const tsvPath = path.join(__dirname, 'compiler', 'route.tsv');
    const outDir = path.join(__dirname, 'public', 'static', 'routes');
    const outPath = path.join(outDir, 'route.json');
    
    if (!fs.existsSync(tsvPath)) {
        console.error(`ERROR: ${tsvPath} not found!`);
        process.exit(1);
    }
    
    fs.mkdirSync(outDir, { recursive: true });
    
    const content = fs.readFileSync(tsvPath, 'utf-8');
    const lines = content.split('\n').filter(l => l.trim().length > 0);
    
    console.log(`Reading ${lines.length - 1} stops from route.tsv...`);
    
    // Find the first actual tracking stop
    let firstTrackingLine = null;
    let firstTrackingLineIdx = -1;
    for (let i = 1; i < lines.length; i++) {
        const row = parseTSVLine(lines[i]);
        if (row.length < 7) continue;
        const region = row[COLUMN_REGION] || '';
        if (!PT_REGIONS.includes(region) && region !== '') {
            firstTrackingLine = row;
            firstTrackingLineIdx = i;
            break;
        }
    }
    
    if (!firstTrackingLine) {
        for (let i = 1; i < lines.length; i++) {
            const row = parseTSVLine(lines[i]);
            if (parseInt(row[COLUMN_UNIXARRIVAL]) > 0) {
                firstTrackingLine = row;
                firstTrackingLineIdx = i;
                break;
            }
        }
    }
    
    const originalTrackingStartTime = parseInt(firstTrackingLine[COLUMN_UNIXARRIVAL]);
    const nowUnix = Math.floor(Date.now() / 1000);
    // Shift timestamps from April 8, 2023 to March 27, 2027 (difference is +125193600 seconds)
    // The previous code subtracted the offset, so we need a negative offset to add time
    const offset = -125193600;
    
    console.log(`First tracking stop: "${firstTrackingLine[COLUMN_CITY]}" at line ${firstTrackingLineIdx}`);
    console.log(`Time offset: ${offset} seconds (tracking will have started ~5 min ago)`);
    
    const result = { destinations: [], generated: nowUnix };
    let distanceKm = 0, distanceMi = 0, errors = 0;
    
    for (let i = 1; i < lines.length; i++) {
        const row = parseTSVLine(lines[i]);
        if (row.length < 16) { continue; }
        
        const index = result.destinations.length;
        const stop = {};
        
        try {
            stop.unixarrival_v2 = parseInt(row[COLUMN_UNIXARRIVAL_ARRIVAL]) - offset;
            stop.unixarrival = parseInt(row[COLUMN_UNIXARRIVAL]) - offset;
            stop.unixdeparture = parseInt(row[COLUMN_UNIXDEPARTURE]) - offset;
        } catch(e) { errors++; continue; }
        
        stop.city = row[COLUMN_CITY] || '';
        stop.region = row[COLUMN_REGION] || '';
        stop.countrycode = (row[COLUMN_COUNTRYCODE] || '').toLowerCase();
        stop.eggsdelivered = parseInt(row[COLUMN_BASKETSDELIVERED]) || 0;
        stop.carrotseaten = parseInt(row[COLUMN_CARROTSEATEN]) || 0;
        stop.lat = parseFloat(row[COLUMN_LATITUDE]) || 0;
        stop.lng = parseFloat(row[COLUMN_LONGITUDE]) || 0;
        stop.population = parseInt(row[COLUMN_POPULATION]) || 0;
        stop.population_year = row[COLUMN_POPULATIONYEAR] || '0';
        stop.elevation = parseInt(row[COLUMN_ELEVATION]) || 0;
        
        const wikiLink = (row[COLUMN_WIKIPEDIALINK] || '').replace('#Climate', '');
        stop.srclink = wikiLink;
        stop.descr = row[COLUMN_WIKIPEDIADESCR] || '';
        stop.timezone = row[COLUMN_TIMEZONE] || '';
        stop.locale = row[COLUMN_LOCALE] || '';
        if (stop.locale === 'None') stop.locale = '';
        
        // Weather: default placeholder, will be overwritten by Open-Meteo
        if (stop.city === 'International Space Station') {
            stop.weather = { tempC: -157, tempF: -250, summary: "Very cold", icon: "wi-stars" };
        } else if (PT_REGIONS.includes(stop.region)) {
            stop.weather = { tempC: 20, tempF: 68, summary: "Clear", icon: "wi-night-clear" };
        } else {
            stop.weather = getWeatherFallback(stop.lat);
        }
        
        if (index > 0) {
            const prev = result.destinations[index - 1];
            const dKm = haversineDistance(prev.lat, prev.lng, stop.lat, stop.lng, false);
            const dMi = haversineDistance(prev.lat, prev.lng, stop.lat, stop.lng, true);
            distanceKm += dKm;
            distanceMi += dMi;
            const delta = stop.unixarrival_v2 - prev.unixdeparture;
            if (delta > 0) {
                prev['speed-kph'] = Math.round((dKm / delta) * 3600 * 10000) / 10000;
                prev['speed-mph'] = Math.round((dMi / delta) * 3600 * 10000) / 10000;
            } else { prev['speed-kph'] = 0; prev['speed-mph'] = 0; }
        }
        
        stop['distance-km'] = Math.round(distanceKm * 10000) / 10000;
        stop['distance-mi'] = Math.round(distanceMi * 10000) / 10000;
        stop['speed-kph'] = 0;
        stop['speed-mph'] = 0;
        
        result.destinations.push(stop);
        if ((index + 1) % 100 === 0) process.stdout.write(`\rProcessed ${index + 1}/${lines.length - 1} stops...`);
    }
    
    if (result.destinations.length > 0) {
        const last = result.destinations[result.destinations.length - 1];
        last['speed-kph'] = 0; last['speed-mph'] = 0;
    }
    
    console.log(`\n\nCompilation complete!`);
    console.log(`  Total stops: ${result.destinations.length}`);
    console.log(`  Total distance: ${Math.round(distanceKm).toLocaleString()} km / ${Math.round(distanceMi).toLocaleString()} mi`);
    
    // Fetch real weather from Open-Meteo
    await fetchAllWeather(result.destinations);
    
    fs.writeFileSync(outPath, JSON.stringify(result));
    console.log(`\nRoute written to: ${outPath}`);
    console.log(`File size: ${(fs.statSync(outPath).size / 1024).toFixed(1)} KB`);
}

main();

