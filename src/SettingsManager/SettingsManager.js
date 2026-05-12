import fireEvent from "../utils/fireEvent"
import frowser from "frowser"

class SettingsManager {
    constructor (props) {
        this.imperial_locales = ["en-us", "en-gb", "en"]
        this.traveled_locales = ["en-us", "en"]
        this.traveled_ls = 2
        this.chromium_browsers = ["Chrome", "Chromium", "Vivaldi", "Brave", "Opera", "Samsung Internet for Android", "Silk", "Puffin"]

        this.browser = frowser.parse(window.navigator.userAgent)
        this.browser_reference = frowser.parse(window.navigator.userAgent)
        if (this.browser.os.name === "iPadOS") {
            this.browser.platform.type = "tablet"
        }

        // If navigator userAgentData is available, use that instead
        if (navigator.userAgentData) {
            navigator.userAgentData.getHighEntropyValues(["platformVersion", "uaFullVersion", "fullVersionList"]).then(function uaCallback(ua) {
                // Still use the UA as the browser name, this is getting it right most of the time
                //this.browser.browser.name = ua.fullVersionList[0].brand
                this.browser.browser.version = ua.uaFullVersion ? ua.uaFullVersion : this.browser_reference.browser.version
                this.browser.os.name = ua.platform
                this.browser.os.version = ua.platformVersion ? ua.platformVersion : this.browser_reference.os.version
                if (this.browser.os.name === "Windows") {
                    // Please blame microsoft for the mess they created with UA Client Hints
                    if (parseInt(this.browser.os.version.split(".")[0]) <= 0) {
                        // If Windows 7/8/8.1, go back to original OS version reported by frowser
                        this.browser.os.version = "7, 8, or 8.1"
                    } else if (parseInt(this.browser.os.version.split(".")[0]) < 10) {
                        this.browser.os.version = "10 (1909 or older)"
                    } else if (parseInt(this.browser.os.version.split(".")[0]) >= 10 && parseInt(this.browser.os.version.split(".")[0]) < 13) {
                        this.browser.os.version = "10 (2004 or newer)"
                    } else {
                        this.browser.os.version = "11"
                    }
                }
            }.bind(this))
        }

        this.ls_available = true
        this.smoothMovement_regupdate_intv = 2
        this.smoothMovement_mapupdate_intv = 4
        this.smoothMovement_arrival_intv_ms = 33  // Default: 30fps arrival animation
        this.map_centered = true
        this.thirdBoxCorrectOrder = ["baskets", "carrots", "distancefromyou", "distance", "speed"]
        // Ads Flag is unused code in-place for v7 when we eventually figure out ads.
        this.settings = {
            appearance: "automatic",
            arrivalFlags: true,
            bunnyBounce: false,
            chromeMapFix: false,
            defaultZL: "default",
            ebArrivalVisible: true,
            esdLocalTimeVisible: false,
            mapMode: "street",
            mobileMetricsVisible: true,
            smoothMovement: "default",
            thirdBox: ["baskets"],
            units: "automatic",
            esdWeatherSummaryVisible: true,
            zoomOnStopArrival: true,
            clockStyle: "automatic",
            arrivalMethod: "geoapi",
            arrivalTimesHoverOver: false,
            curLocLat: 0,
            curLocLng: 0,
            curLocLocation: "",
            curLocLastChange: 0,
            safariFsNudgeDown: false,
            shownPreciseLocationNudge: false,
            haveShownShutdownBanner: false,
            haveShownShutdownModal: false,
            dfyDisabled: false,
            pronunciationPlaybackSpeed: 1.0,
            pronunciationLocale: "automatic"
        }

        this.default_settings = JSON.parse(JSON.stringify(this.settings))

        this.streamer_settings = {
            appearance: "dark",
            arrivalFlags: true,
            bunnyBounce: true,
            chromeMapFix: true,
            defaultZL: "default",
            ebArrivalVisible: false,
            esdLocalTimeVisible: false,
            mapMode: "hybrid",
            mobileMetricsVisible: true,
            smoothMovement: "smoothest",
            thirdBox: ["baskets", "carrots", "distance", "speed"],
            units: "imperial",
            esdWeatherSummaryVisible: true,
            zoomOnStopArrival: true,
            dfyDisabled: true
        }

        this.lowperf_settings = {
            bunnyBounce: false,
            mapMode: "street",
            zoomOnStopArrival: false,
            smoothMovement: "slowest",
            arrivalTimesHoverOver: false,
            thirdBox: ["baskets"]
        }

        this.v5_to_v6_mapping = {
            "appearance": "appearance",
            "arrivalFlags": "arrivalflags",
            "bunnyBounce": "bunnybounce",
            "chromeMapFix": "chromemap_fix",
            "defaultZL": "defaultzl",
            "ebArrivalVisible": "ebarrival",
            "esdLocalTimeVisible": "localtime",
            "mapMode": "mapmode",
            "mobileMetricsVisible": "mobilemetrics",
            "smoothMovement": "smoothmovement",
            "thirdBox": "thirdbox",
            "units": "units",
            "esdWeatherSummaryVisible": "weathersummary"
        }

        try {
            localStorage.setItem("ls-test", "ls-test")
            localStorage.removeItem("ls-test")
        } catch (e) {
            this.ls_available = false
        }

        if (this.ls_available) {
            this.loadSettings()
        }

        this.pcs_listener = window.matchMedia("(prefers-color-scheme: dark)")
        document.addEventListener("v5repop", this.populate_v5_settings.bind(this))
        // We're mostly concerned about appearance changing here.
        window.addEventListener("visibilitychange", this.onFocusHandler.bind(this))
        this.pcs_listener.addListener(this.on_pcs_change.bind(this))

        if (this.traveled_locales.indexOf(navigator.language.toLowerCase()) !== -1) {
            this.traveled_ls = 1
        }
    }

    tearDown() {
        window.removeEventListener("visibilitychange", this.onFocusHandler.bind(this))
        this.pcs_listener.removeListener(this.on_pcs_change.bind(this))
        document.removeEventListener("v5repop", this.populate_v5_settings.bind(this))
    }

    updateMovementIntvs() {
        // Movement timings (base watchdog tick = 50ms)
        // Slowest:   Metric 5fps  (~200ms, %4),  Map 1fps  (~1000ms, %20), Arrival 15fps (~67ms)
        // Slower:    Metric 10fps (~100ms, %2),  Map 2fps  (~500ms,  %10), Arrival 30fps (~33ms)
        // Default:   Metric 10fps (~100ms, %2),  Map 5fps  (~200ms,  %4),  Arrival 30fps (~33ms)
        // Smoother:  Metric 20fps (~50ms,  %1),  Map 10fps (~100ms,  %2),  Arrival 60fps (~16ms)
        // Smoothest: Metric 20fps (~50ms,  %1),  Map 20fps (~50ms,   %1),  Arrival 60fps (~16ms)

        if (this.settings.smoothMovement === "slowest") {
            this.smoothMovement_regupdate_intv = 4
            this.smoothMovement_mapupdate_intv = 20
            this.smoothMovement_arrival_intv_ms = 67   // ~15fps
        } else if (this.settings.smoothMovement === "slower") {
            this.smoothMovement_regupdate_intv = 2
            this.smoothMovement_mapupdate_intv = 10
            this.smoothMovement_arrival_intv_ms = 33   // ~30fps
        } else if (this.settings.smoothMovement === "default") {
            this.smoothMovement_regupdate_intv = 2
            this.smoothMovement_mapupdate_intv = 4
            this.smoothMovement_arrival_intv_ms = 33   // ~30fps
        } else if (this.settings.smoothMovement === "smoother") {
            this.smoothMovement_regupdate_intv = 1
            this.smoothMovement_mapupdate_intv = 2
            this.smoothMovement_arrival_intv_ms = 16   // ~60fps
        } else if (this.settings.smoothMovement === "smoothest") {
            this.smoothMovement_regupdate_intv = 1
            this.smoothMovement_mapupdate_intv = 1
            this.smoothMovement_arrival_intv_ms = 16   // ~60fps
        }
    }

    // Debug method to populate v5 settings
    populate_v5_settings(e) {
        localStorage.setItem("appearance", "light")
        localStorage.setItem("arrivalflags", "on")
        localStorage.setItem("bunnybounce", "on")
        localStorage.setItem("chromemap_fix", "off")
        localStorage.setItem("defaultzl", "default")
        localStorage.setItem("ebarrival", "off")
        localStorage.setItem("localtime", "off")
        localStorage.setItem("mapmode", "hybrid")
        localStorage.setItem("mobilemetrics", "off")
        localStorage.setItem("smoothmovement", "none")
        localStorage.setItem("thirdbox", "baskets")
        localStorage.setItem("units", "automatic")
        localStorage.setItem("weathersummary", "on")
        console.log("Repopulated v5 settings!")
    }

    // THIS METHOD SHOULD NOT HAVE TO CHANGE PERIOD. DO NOT EDIT. KEEP AS IS.
    // Update - 1/19/23: It had to change.
    migrate_v5_to_v6() {
        // New method that loops through a known map of v5->v6 to also allow for partial migrations.
        // It also protects against when something went wrong and if a setting value is undefined.
        for (const [key, value] of Object.entries(this.v5_to_v6_mapping)) {
            if (localStorage.getItem(value) !== null) {
                this.set(key, localStorage.getItem(value))
                if (key === "defaultZL") {
                    if (this.settings.defaultZL > 11) {
                        this.settings.defaultZL = 11
                    }
                } else if (key === "smoothMovement") {
                    // We just have to remap none to slowest and smooth to the new default.
                    // smoother and smoothest retain the same name and settings.
                    if (this.settings.smoothMovement === "none") {
                        this.settings.smoothMovement = "slowest"
                    } else if (this.settings.smoothMovement === "smooth") {
                        this.settings.smoothMovement = "default"
                    }
                }
                // Remove old v5 setting from local storage now that it's migrated
                localStorage.removeItem(value)
            } else if (this.settings.key === undefined) {
                this.settings.key = this.default_settings.key
            }
        }
        // Rewrite settings
        localStorage.setItem("settings", JSON.stringify(this.settings))
    }

    // Migrate v6 settings to v7 (third box)
    migrate_v6_to_v7() {
        if (typeof this.settings.thirdBox === 'string') {
            this.settings.thirdBox = [this.settings.thirdBox]
        }

        localStorage.setItem("settings", JSON.stringify(this.settings))
    }

    migrate_v712() {
        if (this.settings.thirdBox.indexOf("progress") !== -1) {
            this.thirdbox_remove("progress")
        }

        if (this.settings.thirdBox.indexOf("distance") !== -1 && this.settings.thirdBox.indexOf("distancefromyou") !== -1) {
            this.thirdbox_remove("distance")
            this.thirdbox_remove("distancefromyou")
            this.thirdbox_add("distance")
            this.thirdbox_add("distancefromyou")
        }

        if (this.settings.thirdBox.length === 0) {
            this.thirdbox_add("baskets")
        }
    }

    loadSettings() {
        // Load settings is now about ten million times different.
        // We run the v5 to v6 migrate on every load for two purposes.
        // If we're at a clean slate, running that method does nothing. Everything is undefined so we stick with the default settings.
        // If we have a partial migration - then that's great, we only migrate what new setting comes about. Fantastic.
        // IF we have a full migration - same dealio, now just everything is defined.
        // If we also have undefined values in settings - this also protects against it.
        // I think this should work don't ask me tho
        if (localStorage.getItem("settings") !== null) {
            let loading_settings = JSON.parse(localStorage.getItem("settings"))
            for (const [key, value] of Object.entries(loading_settings)) {
                this.settings[key] = value
            }
        }

        this.migrate_v5_to_v6()
        this.migrate_v6_to_v7()
        this.migrate_v712()
        this.updateMovementIntvs()
    }

    onFocusHandler(e) {
        // When we regain focus we mostly care about if the apperance has actually changed.
        // We don't care if other settings changed, this is the exact same behavior from v5
        if (this.ls_available) {
            let loading_settings = JSON.parse(localStorage.getItem("settings"))
            for (const [key, value] of Object.entries(loading_settings)) {
                if (key === "appearance") {
                    this.settings[key] = value
                    this.change_body_darkmode()
                    fireEvent("settingChanged", {key: "appearance", value: this.settings[key]})
                    fireEvent("appearanceChanged", {appearance: this.get_actual_appearance()})
                } 
            }
        }
    }

    // Gets the actual appearance mode to be in (light/dark)
    get_actual_appearance() {
        if (this.settings.appearance !== "automatic") {
            return this.settings.appearance
        } else {
            if ((window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
                return "dark"
            } else if ((!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches))) {
                return "light"
            }
        }
    }

    get_actual_units() {
        if (this.settings.units !== "automatic") {
            return this.settings.units
        } else {
            if (this.imperial_locales.indexOf(navigator.language.toLowerCase()) !== -1) {
                return "imperial"
            } else {
                return "metric"
            }
        }
    }

    // Again, mostly for settings
    get_auto_units() {
        if (this.imperial_locales.indexOf(navigator.language.toLowerCase()) !== -1) {
            return "Imperial"
        } else {
            return "Metric"
        }
    }

    get_auto_clockstyle() {
        try {
            let locale = new Intl.Locale(navigator.language)
            let hourcycle = locale.hourCycle
            if (hourcycle === undefined) {
                // If hourcycles is undefined here it doesn't matter just return 12 hour
                hourcycle = locale.hourCycles[0]
            }
            
            if (hourcycle === "h11") {
                return "12 hour (- 1)"
            } else if (hourcycle === "h12") {
                return "12 hour"
            // This is a *tad* confusing because most countries default to a 23 hour clock cycle.
            // For our purposes we will call it 24 hour, then h24 with 24 hour + 1
            } else if (hourcycle === "h23") {
                return "24 hour"
            } else if (hourcycle === "h24") {
                return "24 hour (+ 1)"
            }
        } catch {
            return "12 hour"
        }
    }

    get_actual_clockstyle() {
        if (this.settings.clockStyle === "automatic") {
            if (this.get_auto_clockstyle() === "12 hour (- 1)") {
                return "h11"
            } else if (this.get_auto_clockstyle() === "12 hour") {
                return "h12"
            } else if (this.get_auto_clockstyle() === "24 hour") {
                return "h23"
            } else if (this.get_auto_clockstyle() === "24 hour (+ 1)") {
                return "h24"
            }
        } else {
            return this.settings.clockStyle
        }
    }

    // Method to change the body data attribute to dark or not
    change_body_darkmode() {
        if (this.get_actual_appearance() === "dark") {
            document.body.dataset.dark = "true"
        } else if (this.get_actual_appearance() === "light") {
            document.body.dataset.dark = "false"
        }
    }

    // Mostly for settings
    get_pcs_appearance() {
        if ((window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
            return "Dark"
        } else if ((!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches))) {
            return "Light"
        }
    }

    on_pcs_change() {
        if (this.settings.appearance === "automatic") {
            this.change_body_darkmode()
            fireEvent("appearanceChanged", {color: this.get_actual_appearance()})
        }
    }
    
    get(key) {
        if (key === "appearance_actual") {
            return this.get_actual_appearance()
        } else if (key === "defaultZL_actual") {
            if (this.settings.defaultZL === "default") {
                if (this.browser.platform.type === "mobile") {
                    return 5
                } else {
                    return 6
                }
            } else {
                return this.settings.defaultZL
            }
        } else if (key === "units_actual") {
            return this.get_actual_units()
        } else {
            return this.settings[key]
        }
    }

    // All setting should get passed through this method, as it wraps localstorage and such.
    set(key, value) {
        // Convert on/off into true/false
        if (value === "on" || value === "true") {
            value = true
        } else if (value === "off" || value === "false") {
            value = false
        }

        if (key === "defaultZL") {
            if (this.browser.platform.type === "mobile" && value === 5) {
                value = "default"
            } else if (this.browser.platform.type !== "mobile" && value === 6) {
                value = "default"
            }
        }

        if (this.settings[key] !== value || key === "thirdBox") {
            this.settings[key] = value
            if (key === "smoothMovement") {
                this.updateMovementIntvs()
            } else if (key === "appearance") {
                this.change_body_darkmode()
                fireEvent("appearanceChanged", {color: this.get_actual_appearance()})
            } else if (key === "units") {
                fireEvent("unitsChanged", {units: this.get_actual_units()})
            }

            fireEvent("settingChanged", {setting: key, value: value})
            if (this.ls_available) {
                localStorage.setItem("settings", JSON.stringify(this.settings))
            }
        } else {
            // for arrival method, we fire the setting change anyway for recalc purposes
            if (key === "arrivalMethod") {
                fireEvent("settingChanged", {setting: key, value: value})
            }
        }
    }

    // Adds to the thirdbox array
    thirdbox_add(value) {
        if (this.settings.thirdBox.indexOf(value) === -1) {
            let tempArray = this.settings.thirdBox
            tempArray.push(value)
            let correctOrderArray = this.thirdBoxCorrectOrder.filter(item => tempArray.indexOf(item) !== -1)
            this.set("thirdBox", correctOrderArray)
        }
    }

    // Removes from the thirdbox array
    // No need to play around with the correct order here. 
    thirdbox_remove(value) {
        // Updated in v7.1 - allow users to have zero metrics shown.
        if (this.settings.thirdBox.indexOf(value) !== -1) {
            let tempArray = this.settings.thirdBox.filter(item => item !== value)
            this.set("thirdBox", tempArray)
        }
    }

    set_defaults() {
        let old_shutdown_banner_value = this.settings.haveShownShutdownBanner
        let old_shutdown_modal_value = this.settings.haveShownShutdownModal

        for (const [key, value] of Object.entries(this.default_settings)) {
            this.set(key, value)
        }

        this.set("haveShownShutdownBanner", old_shutdown_banner_value)
        this.set("haveShownShutdownModal", old_shutdown_modal_value)
        
        fireEvent("alertShow", {message: "Successfully set default settings.", timeout: 5, severity: "success", nonblocking: false})
    }

    set_streamer() {
        for (const [key, value] of Object.entries(this.streamer_settings)) {
            if (key === "chromeMapFix" && !this.is_chromium_browser()) {
                continue
            }

            this.set(key, value)
        }
        fireEvent("alertShow", {message: "Successfully set optimal livestreaming settings.", timeout: 5, severity: "success", nonblocking: false})
    }

    set_lowperf() {
        for (const [key, value] of Object.entries(this.lowperf_settings)) {
            this.set(key, value)
        }

        fireEvent("alertShow", {message: "Successfully set optimal low performance settings.", timeout: 5, severity: "success", nonblocking: false})
    }

    set_map_centered_state(value) {
        this.map_centered = value
        fireEvent("centeredStateChanged", {state: this.map_centered})
    }

    is_chromium_browser() {
        // All Chrome browsers use Blink therefore just detect Blink why didn't we think of this before?!
        // Except for Microsoft Edge, Bowser still thinks its engine is EdgeHTML so we filter by its name for the new edge (and it's so unlikely someone is using old edge)
        // Except for iOS Edge, because that's WebKit
        if (this.browser.engine.name === "Blink" || (this.browser.browser.name === "Microsoft Edge" && this.browser.os.name !== "iOS")) {
            return true
        } else {
            return false
        }
    }

    // Gets the image src for the bunny arrival icon depending on the current smoothness setting
    get_bunnyarrival_imagesrc() {
        if (this.settings.smoothMovement === "slowest") {
            return "/assets/icons/FinalBunnyStop120-15fps.png"
        } else if (this.settings.smoothMovement === "smoother" || this.settings.smoothMovement === "smoothest") {
            return "/assets/icons/FinalBunnyStop120-60fps.png"
        } else {
            return "/assets/icons/FinalBunnyStop120-30fps.png"
        }
    }
}

export default SettingsManager