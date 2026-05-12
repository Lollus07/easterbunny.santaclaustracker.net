import React from "react"
import "./Map.css"
import fireEvent from "../../utils/fireEvent"
import timeFormat from "../../TimeFormatter/TimeFormatter";
import L from "leaflet"
import "leaflet/dist/leaflet.css"

class MapBase extends React.Component {
    constructor(props) {
        super(props)
        this.map = null;
        this.dataMgr = props.dataMgr;
        this.settingsMgr = props.settingsMgr;
        this.bunny_position = null;
        this.scaffolded = 0
        this.scaffold_in_progress = false;
        this.map_mode = "street"
        this.lastStopStateChange = -1
        this.lastMapUpdate = -1
        this.markers = {}
        this.old_iw = window.innerWidth
        this.old_ih = window.innerHeight
        this.old_window_orienation = window.orientation
        this.tileLayers = {}
        // World-wrap duplicate markers & bunny
        this.markerDuplicates = {}
        this.bunnyMarkerDupes = []
        // IDL crossing: track unwrapped longitude to prevent map snap-back
        this._lastRawLng = null
        this._lngOffset = 0
    }

    // Creates a duplicate marker at lng ± 360 for world-wrap continuity
    _addWorldWrapDuplicates(marker, lat, lng, opts) {
        const dupes = []
        for (const offset of [-360, 360]) {
            const dupe = L.marker([lat, lng + offset], opts).addTo(this.map)
            // Copy click handler if interactive
            if (opts.interactive !== false) {
                marker.getPopup && dupe.bindPopup(marker.getPopup())
            }
            dupes.push(dupe)
        }
        return dupes
    }

    lowheight_shift(bypass_oldih) {
        let tBM = 0
        if (window.innerWidth <= 576) {
            if (this.dataMgr.routeState === 1) {
                tBM = this.settingsMgr.settings.mobileMetricsVisible ? 50 : 25
            } else if (this.dataMgr.routeState >= 2) {
                if (this.settingsMgr.settings.mobileMetricsVisible) {
                    tBM = (this.settingsMgr.settings.thirdBox.length) * 25
                }
            }
        }
        if ((window.innerHeight - tBM) === this.old_ih && !bypass_oldih) return

        if ((window.innerHeight - tBM) > 551 && this.old_ih <= 551) {
            this.map.panBy([0, this.pxoffset], { animate: false })
            this.oldpxoffset = this.pxoffset
            this.pxoffset = 0
        } else if ((window.innerHeight - tBM) <= 551) {
            this.oldpxoffset = this.pxoffset
            if ((window.innerHeight - tBM) >= 500) this.pxoffset = (window.innerHeight + tBM) * 0.15
            else if ((window.innerHeight - tBM) >= 400) this.pxoffset = (window.innerHeight + tBM) * 0.20
            else if ((window.innerHeight - tBM) >= 350) this.pxoffset = (window.innerHeight + tBM) * 0.25
            else if ((window.innerHeight - tBM) >= 300) this.pxoffset = (window.innerHeight + tBM) * 0.30
            else this.pxoffset = (window.innerHeight + tBM) * 0.35

            if (this.old_ih <= 551) this.map.panBy([0, -(this.pxoffset - this.oldpxoffset)], { animate: false })
            else this.map.panBy([0, -this.pxoffset], { animate: false })
        }

        if ((this.old_window_orienation === 0 && (window.orientation === -90 || window.orientation === 90) && window.innerHeight < 520) || ((this.old_window_orienation === -90 || this.old_window_orienation === 90) && window.orientation === 0)) {
            if (this.settingsMgr.browser.browser.name === "Safari" || this.settingsMgr.browser.os.name === "iOS") {
                setTimeout(() => { window.scrollTo(0, 1) }, 50)
            }
        }
        this.old_ih = (window.innerHeight - tBM)
        this.old_iw = window.innerWidth
        this.old_window_orienation = window.orientation
    }

    renderBasketTitle(index) {
        if (this.settingsMgr.get("arrivalTimesHoverOver")) {
            let prevstop_data = this.dataMgr.getStopInfo(index - 1)
            let stopdata = this.dataMgr.getStopInfo(index)
            let nextstop_data = this.dataMgr.getStopInfo(index + 1)
            let timestr = timeFormat(prevstop_data.unixarrival, stopdata.unixarrival, nextstop_data.unixarrival, "marker", undefined, undefined, this.settingsMgr)
            return `${stopdata['city']}${stopdata['region'] !== '' ? ', ' + stopdata['region'] : ''}\nArrived: ${timestr}\nFor more info, click on this basket!`
        } else {
            let stopdata = this.dataMgr.getStopInfo(index)
            return `${stopdata['city']}${stopdata['region'] !== '' ? ', ' + stopdata['region'] : ''}\nFor more info, click on this basket!`
        }
    }

    renderBasketIcon(index) {
        try { if (this.markers[index] !== undefined) return } catch (e) { /* */ }
        if (index === this.dataMgr.route.length - 1 || index <= this.dataMgr.ptEnds + 1) {
            this.markers[index] = null
            return
        }

        let stopdata = this.dataMgr.getStopInfo(index)
        let iconToUse = stopdata.city === "International Space Station" ? this.iss_icon : this.basket_icon
        let title = this.renderBasketTitle(index)

        let marker = L.marker([stopdata['lat'], stopdata['lng']], {
            icon: iconToUse, title: title, zIndexOffset: index
        }).addTo(this.map)

        marker.on('click', () => { fireEvent("esdLaunch_tap", { index: index }) })
        marker.bindTooltip(title, { direction: 'top', offset: [0, -12], className: 'basket-tooltip' })

        // World-wrap duplicates
        const dupes = []
        for (const offset of [-360, 360]) {
            const dupe = L.marker([stopdata['lat'], stopdata['lng'] + offset], {
                icon: iconToUse, title: title, zIndexOffset: index
            }).addTo(this.map)
            dupe.on('click', () => { fireEvent("esdLaunch_tap", { index: index }) })
            dupe.bindTooltip(title, { direction: 'top', offset: [0, -12], className: 'basket-tooltip' })
            dupes.push(dupe)
        }

        this.markers[index] = marker
        this.markerDuplicates[index] = dupes
    }

    rerenderBasketTitles() {
        for (let i = 0; i < this.dataMgr.routeLength; i++) {
            if (this.markers[i] != null) {
                let title = this.renderBasketTitle(i)
                this.markers[i].options.title = title
                if (this.markers[i].getTooltip()) this.markers[i].setTooltipContent(title)
                // Update duplicates too
                if (this.markerDuplicates[i]) {
                    this.markerDuplicates[i].forEach(d => {
                        d.options.title = title
                        if (d.getTooltip()) d.setTooltipContent(title)
                    })
                }
            }
        }
    }

    // Refresh bunnyMarkerEl reference (Leaflet recreates _icon DOM on setIcon/setLatLng)
    _refreshBunnyEl() {
        if (this.bunnyMarker && this.bunnyMarker._icon) {
            this.bunnyMarkerEl = this.bunnyMarker._icon
        }
    }

    // Apply or remove bounce class on bunny + all duplicates
    // Uses retry to handle Leaflet async DOM element creation
    _setBunnyBounce(enabled) {
        this._pendingBounce = enabled
        const apply = () => {
            this._refreshBunnyEl()
            const allEls = []
            if (this.bunnyMarkerEl) allEls.push(this.bunnyMarkerEl)
            this.bunnyMarkerDupes.forEach(d => { if (d._icon) allEls.push(d._icon) })

            allEls.forEach(el => {
                if (enabled) el.classList.add('bunny-bounce')
                else el.classList.remove('bunny-bounce')
            })
        }
        // Apply immediately + retry after short delays (Leaflet may recreate DOM)
        apply()
        setTimeout(apply, 60)
        setTimeout(apply, 200)
    }

    onRouteStateChange(e) {
        if (e.detail.state === 2) {
            this.map.setZoom(this.settingsMgr.get("defaultZL_actual"))
        } else if (e.detail.state === 3) {
            this.onMapUpdate(e, "stopDep")
            setTimeout(() => { this.onMapUpdate(e, "stopDep") }, 750)
            this._setBunnyBounce(false)
        }
        this.lowheight_shift(true)
    }

    onStopArrival(e) {
        this.lastStopStateChange = e.detail.ts
        this.bunnyMarker.setIcon(this.bunny_icon_bounce)
        this.bunnyMarkerDupes.forEach(d => d.setIcon(this.bunny_icon_bounce))
        this._setBunnyBounce(false)
        this.onMapUpdate(e)
        if (this.settingsMgr.map_centered && this.settingsMgr.settings.zoomOnStopArrival) {
            this.map.setZoom(this.settingsMgr.get("defaultZL_actual") + 3)
        }
    }

    onStopDeparture(e) {
        this.lastStopStateChange = e.detail.ts
        this.renderBasketIcon(e.detail.id)
        this.onMapUpdate(e, "stopDep")
        if (this.dataMgr.nextStopState === 1) return

        this.bunnyMarker.setIcon(this.bunny_icon)
        this.bunnyMarkerDupes.forEach(d => d.setIcon(this.bunny_icon))

        const shouldBounce = this.settingsMgr.get("bunnyBounce") && this.dataMgr.routeState === 2
        // Leaflet recreates DOM on setIcon, wait a tick before applying bounce
        setTimeout(() => { this._setBunnyBounce(shouldBounce) }, 50)

        if (this.settingsMgr.map_centered && this.dataMgr.routeState === 2 && this.settingsMgr.settings.zoomOnStopArrival) {
            this.map.setZoom(this.settingsMgr.get("defaultZL_actual"))
        }
    }

    onMapUpdate(e, context) {
        // Now handled by _renderLoop for 60fps smoothness
        // We just update the state/icons here if needed
        if (context === "stopDep") {
            this.lastStopStateChange = e.detail.ts
        }
    }

    changeMapStyle() {
        let appearance = this.settingsMgr.get("appearance_actual")
        let map_mode = this.settingsMgr.get("mapMode")
        Object.values(this.tileLayers).forEach(layer => {
            if (this.map.hasLayer(layer)) this.map.removeLayer(layer)
        })
        if (map_mode === "street") {
            (appearance === "dark" ? this.tileLayers.dark : this.tileLayers.light).addTo(this.map)
        } else if (map_mode === "hybrid" || map_mode === "satellite") {
            this.tileLayers.satellite.addTo(this.map)
            if (map_mode === "hybrid") this.tileLayers.labels.addTo(this.map)
        }
    }

    changeDefaultZL() {
        if (this.settingsMgr.map_centered && this.dataMgr.routeState === 2 && this.dataMgr.nextStopState === 0) {
            this.map.setZoom(this.settingsMgr.get("defaultZL_actual"))
        } else if (this.settingsMgr.map_centered && this.dataMgr.routeState === 2 && this.dataMgr.nextStopState === 1) {
            this.map.setZoom(this.settingsMgr.settings.zoomOnStopArrival ? this.settingsMgr.get("defaultZL_actual") + 3 : this.settingsMgr.get("defaultZL_actual"))
        }
    }

    changeBunnyBounce() {
        if (this.dataMgr.routeState === 2 && this.dataMgr.nextStopState === 0) {
            this._setBunnyBounce(!!this.settingsMgr.get("bunnyBounce"))
        } else {
            this._setBunnyBounce(false)
        }
    }

    changeChromeMapFix() { /* Not needed for Leaflet */ }

    changeStopArrivalZoom() {
        if (this.settingsMgr.settings.zoomOnStopArrival && this.dataMgr.routeState === 2 && this.dataMgr.nextStopState === 1 && this.settingsMgr.map_centered) {
            this.map.setZoom(this.settingsMgr.get("defaultZL_actual") + 3)
        } else if (!this.settingsMgr.settings.zoomOnStopArrival && this.dataMgr.routeState === 2 && this.dataMgr.nextStopState === 1 && this.settingsMgr.map_centered) {
            this.map.setZoom(this.settingsMgr.get("defaultZL_actual"))
        }
        this.onMapUpdate({ detail: { ts: new Date().getTime() / 1000 } })
    }

    onSettingChange(e) {
        if (e.detail.setting === "mapMode") this.changeMapStyle()
        else if (e.detail.setting === "bunnyBounce") this.changeBunnyBounce()
        else if (e.detail.setting === "defaultZL") this.changeDefaultZL()
        else if (e.detail.setting === "chromeMapFix") this.changeChromeMapFix()
        else if (e.detail.setting === "zoomOnStopArrival") this.changeStopArrivalZoom()
        else if (e.detail.setting === "thirdBox" || e.detail.setting === "mobileMetricsVisible") this.lowheight_shift(true)
        else if (e.detail.setting === "arrivalTimesHoverOver") this.rerenderBasketTitles()
        else if (e.detail.setting === "smoothMovement") {
            this.bunny_icon_bounce = this.createBunnyIcon(this.settingsMgr.get_bunnyarrival_imagesrc(), 60)
            const icon = this.dataMgr.nextStopState === 1 ? this.bunny_icon_bounce : this.bunny_icon
            this.bunnyMarker.setIcon(icon)
            this.bunnyMarkerDupes.forEach(d => d.setIcon(icon))
        }
    }

    onBulkStopUpdate(e) {
        for (let i = e.detail.start; i <= e.detail.end; i++) this.renderBasketIcon(i)
    }

    onMapCenterStateChange(e) {
        if (e.detail.state) {
            e.detail['ts'] = new Date().getTime() / 1000
            this.onMapUpdate(e)
            this.map.setZoom(this.dataMgr.nextStopState === 1 ? this.settingsMgr.get("defaultZL_actual") + 3 : this.settingsMgr.get("defaultZL_actual"))
        }
    }

    onESDLaunch(e) {
        if (this.dataMgr.routeState === 3 || !this.settingsMgr.map_centered) {
            let stopdata = this.dataMgr.getStopInfo(e.detail.index)
            let stopLatLng = L.latLng(stopdata.lat, stopdata.lng)
            let targetPoint = this.map.latLngToContainerPoint(stopLatLng)
            targetPoint.y = targetPoint.y - this.pxoffset
            this.map.panTo(this.map.containerPointToLatLng(targetPoint))
        }
    }

    onAppearanceChange(e) { this.changeMapStyle() }

    createBunnyIcon(url, size) {
        return L.icon({ iconUrl: url, iconSize: [size, size], iconAnchor: [size / 2, size / 2], popupAnchor: [0, -size / 2] })
    }
    createSmallIcon(url, size) {
        return L.icon({ iconUrl: url, iconSize: [size, size], iconAnchor: [size / 2, size / 2], popupAnchor: [0, -size / 2] })
    }

    scaffoldMapBase() {
        this.bunny_icon = this.createBunnyIcon(`/assets/icons/bunny-120.png`, 60)
        this.bunny_icon_bounce = this.createBunnyIcon(this.settingsMgr.get_bunnyarrival_imagesrc(), 60)
        this.basket_icon = this.createSmallIcon(`/assets/icons/basket-96.png`, 24)
        this.iss_icon = this.createSmallIcon(`/assets/icons/iss-96-3.png`, 24)

        this.bunnyMarker = null;
        this.bunnyMarkerEl = null;
        this.bunnyMarkerDupes = [];
        this.pxoffset = 0;
        this.oldpxoffset = 0;

        this.bunny_position = this.dataMgr.getEasterBunnyPosition(new Date().getTime() / 1000)

        let initialZoom;
        if (this.dataMgr.routeState === 1 || this.dataMgr.routeState === 3) initialZoom = 3
        else if (this.dataMgr.routeState === 2) initialZoom = (this.dataMgr.nextStopState === 1 && this.settingsMgr.get("zoomOnStopArrival")) ? this.settingsMgr.get("defaultZL_actual") + 3 : this.settingsMgr.get("defaultZL_actual")
        else initialZoom = 3

        // Create Leaflet map without worldCopyJump for seamless linear travel
        this.map = L.map('map', {
            center: [this.bunny_position.lat, this.bunny_position.lng],
            zoom: initialZoom,
            zoomControl: false, // Moved to bottomright below
            attributionControl: true,
            keyboard: false,
            worldCopyJump: false,
            inertia: true
        })
        L.control.zoom({ position: 'bottomright' }).addTo(this.map)

        // Start rendering loop with per-component FPS control
        this._lastMapRenderTime = 0
        this._lastArrivalRenderTime = 0
        this._renderLoopId = requestAnimationFrame(this._renderLoop)

        // Tile layers — Free and legal (No API Key required for basic usage)
        this.tileLayers.light = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
            attribution: 'Tiles &copy; Esri &mdash; Source: Esri, DeLorme, NAVTEQ, USGS, Intermap, iPC, NRCAN, Esri Japan, METI, Esri China (Hong Kong), Esri (Thailand), TomTom, 2012',
            maxZoom: 19
        })
        this.tileLayers.dark = L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/">CARTO</a>',
            subdomains: 'abcd', maxZoom: 20
        })
        this.tileLayers.satellite = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
            attribution: 'Tiles &copy; Esri', maxZoom: 19
        })
        this.tileLayers.labels = L.tileLayer('https://{s}.basemaps.cartocdn.com/light_only_labels/{z}/{x}/{y}{r}.png', {
            subdomains: 'abcd', maxZoom: 20, pane: 'overlayPane'
        })

        this.changeMapStyle()

        // Create bunny marker + world-wrap duplicates
        let initialIcon = this.dataMgr.nextStopState === 1 ? this.bunny_icon_bounce : this.bunny_icon
        this.bunnyMarker = L.marker([this.bunny_position.lat, this.bunny_position.lng], {
            icon: initialIcon, zIndexOffset: 2000, interactive: false
        }).addTo(this.map)

        // Duplicates at lng ± 360
        for (const offset of [-360, 360]) {
            const dupe = L.marker([this.bunny_position.lat, this.bunny_position.lng + offset], {
                icon: initialIcon, zIndexOffset: 2000, interactive: false
            }).addTo(this.map)
            this.bunnyMarkerDupes.push(dupe)
        }

        // Apply initial bounce after DOM is ready
        setTimeout(() => {
            const shouldBounce = this.settingsMgr.settings.bunnyBounce && this.dataMgr.routeState === 2 && this.dataMgr.nextStopState === 0
            this._setBunnyBounce(shouldBounce)
        }, 150)

        // Register event listeners
        this.onMapUpdateBound = this.onMapUpdate.bind(this);
        this.onRouteStateChangeBound = this.onRouteStateChange.bind(this);
        this.onStopArrivalBound = this.onStopArrival.bind(this);
        this.onStopDepartureBound = this.onStopDeparture.bind(this);
        this.onSettingChangeBound = this.onSettingChange.bind(this);
        this.onAppearanceChangeBound = this.onAppearanceChange.bind(this);
        this.onMapCenterStateChangeBound = this.onMapCenterStateChange.bind(this);
        this.onESDLaunchBound = this.onESDLaunch.bind(this);
        this.onBulkStopUpdateBound = this.onBulkStopUpdate.bind(this);
        this.onResizeBound = function () {
            setTimeout(this.lowheight_shift.bind(this), 600)
            if (this.map) this.map.invalidateSize()
        }.bind(this);

        document.addEventListener("mapUpdate", this.onMapUpdateBound)
        document.addEventListener("routeStateChange", this.onRouteStateChangeBound)
        document.addEventListener("stopArrival", this.onStopArrivalBound)
        document.addEventListener("stopDeparture", this.onStopDepartureBound)
        document.addEventListener("settingChanged", this.onSettingChangeBound)
        document.addEventListener("appearanceChanged", this.onAppearanceChangeBound)
        document.addEventListener("centeredStateChanged", this.onMapCenterStateChangeBound)
        document.addEventListener("esdLaunch", this.onESDLaunchBound)
        document.addEventListener("bulkStopUpdate", this.onBulkStopUpdateBound)
        window.addEventListener("resize", this.onResizeBound)

        // Render existing stop markers
        for (let i = 0; i <= this.dataMgr.lastStopId; i++) this.renderBasketIcon(i)

        this.lowheight_shift(true)
        this.scaffolded = 1
        this.scaffold_in_progress = false
    }

    _renderLoop = () => {
        if (!this.map) return
        const now = performance.now()

        // Map position update: throttled by smoothMovement_mapupdate_intv * 50ms
        const mapIntervalMs = this.settingsMgr.smoothMovement_mapupdate_intv * 50
        if (now - this._lastMapRenderTime >= mapIntervalMs) {
            this._lastMapRenderTime = now
            const ts = new Date().getTime() / 1000
            this._updateBunnySmooth(ts)
        }

        // Arrival animation (bunny bounce icon): throttled by smoothMovement_arrival_intv_ms
        const arrivalIntervalMs = this.settingsMgr.smoothMovement_arrival_intv_ms
        if (now - this._lastArrivalRenderTime >= arrivalIntervalMs) {
            this._lastArrivalRenderTime = now
            this._refreshBunnyEl()
            if (this._pendingBounce) {
                const allEls = []
                if (this.bunnyMarkerEl) allEls.push(this.bunnyMarkerEl)
                this.bunnyMarkerDupes.forEach(d => { if (d._icon) allEls.push(d._icon) })
                allEls.forEach(el => { if (el && !el.classList.contains('bunny-bounce')) el.classList.add('bunny-bounce') })
            }
        }

        this._renderLoopId = requestAnimationFrame(this._renderLoop)
    }

    _updateBunnySmooth(ts) {
        if (!this.bunnyMarker || !this.dataMgr.route) return

        this.bunny_position = this.dataMgr.getEasterBunnyPosition(ts)
        let rawLng = this.bunny_position.lng

        // Robust IDL crossing for continuous longitude (unwrapped)
        if (this._lastRawLng !== null) {
            let delta = rawLng - this._lastRawLng
            if (delta > 180) this._lngOffset -= 360
            else if (delta < -180) this._lngOffset += 360
        }
        this._lastRawLng = rawLng
        let unwrappedLng = rawLng + this._lngOffset

        let bunnyLatLng = L.latLng(this.bunny_position.lat, unwrappedLng)
        this.bunnyMarker.setLatLng(bunnyLatLng)

        // Update duplicates for world-wrap visibility
        this.bunnyMarkerDupes.forEach((d, i) => {
            const offset = i === 0 ? -360 : 360
            d.setLatLng(L.latLng(this.bunny_position.lat, unwrappedLng + offset))
        })

        // Smooth map centering
        if (this.settingsMgr.map_centered && (this.dataMgr.routeState === 2 || this.dataMgr.routeState === 1)) {
            let targetPoint = this.map.latLngToContainerPoint(bunnyLatLng)
            targetPoint.y = targetPoint.y - this.pxoffset
            let targetLatLng = this.map.containerPointToLatLng(targetPoint)
            this.map.setView(targetLatLng, this.map.getZoom(), { animate: false })
        }
    }

    componentWillUnmount() {
        cancelAnimationFrame(this._renderLoopId)
        if (this.map) {
            this.map.remove()
            this.map = null
            this.scaffolded = 0
            this.scaffold_in_progress = false
            this.markers = {}
            this.markerDuplicates = {}
            this.bunnyMarkerDupes = []
            this.bunnyMarker = null
            this.bunnyMarkerEl = null
            this._lastRawLng = null
            this._lngOffset = 0
        }
        if (this.onMapUpdateBound) {
            document.removeEventListener("mapUpdate", this.onMapUpdateBound)
            document.removeEventListener("routeStateChange", this.onRouteStateChangeBound)
            document.removeEventListener("stopArrival", this.onStopArrivalBound)
            document.removeEventListener("stopDeparture", this.onStopDepartureBound)
            document.removeEventListener("settingChanged", this.onSettingChangeBound)
            document.removeEventListener("appearanceChanged", this.onAppearanceChangeBound)
            document.removeEventListener("centeredStateChanged", this.onMapCenterStateChangeBound)
            document.removeEventListener("esdLaunch", this.onESDLaunchBound)
            document.removeEventListener("bulkStopUpdate", this.onBulkStopUpdateBound)
            window.removeEventListener("resize", this.onResizeBound)
        }
    }

    componentDidMount() {
        if (this.scaffolded !== 0 || this.scaffold_in_progress) return
        this.scaffold_in_progress = true
        this.scaffoldMapBase()
    }

    shouldComponentUpdate() {
        return false;
    }

    render() {
        return (<div id="map"></div>)
    }
}

export default MapBase
