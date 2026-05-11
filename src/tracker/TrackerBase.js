// This is the Tracker Base class. It just does something bro idk
import React from 'react';
import DataManager from './DataManager';
import ButtonsBase from './buttons/ButtonsBase';
import CountdownBase from './countdown/CountdownBase';
import SettingsManager from '../SettingsManager/SettingsManager';
import MetricsBase from './metrics/MetricsBase';
import AlertBox from './alerts/AlertBox';
import { MDBProgress, MDBProgressBar } from 'mdb-react-ui-kit';
import { Cancel } from '@mui/icons-material';
import "./TrackerBase.css";
import ESDModal from './esd/ESD';
import GeoMetrics from './metrics/GeoMetrics';
//import DonateBanner from './DonateBanner';
// Google Maps Loader removed - using Leaflet instead (loads synchronously)
import MapBase from './map/MapBase';
import fireEvent from '../utils/fireEvent';
import ShutdownBanner from './ShutdownBanner';
import ShutdownModal from './ShutdownModal';
import ShutdownBase from './shutdown/ShutdownBase';

class TrackerBase extends React.Component {
    constructor() {
        super();
        this.settingsMgr = new SettingsManager()
        this.dataMgr = new DataManager(this.settingsMgr)
        this.state = {
            routeState: -1,
            scaffolded: 0,
            loadProgress: 0,
            scaffoldedError: 0,
            scaffoldedErrorMessage: ""
        }
        this.geoMetrics = new GeoMetrics({dataMgr: this.dataMgr, settingsMgr: this.settingsMgr})
        //this.donateBanner = new DonateBanner({dataMgr: this.dataMgr, settingsMgr: this.settingsMgr})
        this.shutdownBanner = new ShutdownBanner({dataMgr: this.dataMgr, settingsMgr: this.settingsMgr})

        this.onRouteStateChangeBound = this.onRouteStateChange.bind(this)
        this.onScaffoldProgressChangeBound = this.onScaffoldProgressChange.bind(this)
        this.onScaffoldFailedBound = this.onScaffoldFailed.bind(this)
        this.onSettingChangeBound = this.onSettingChange.bind(this)
    }

    onRouteStateChange(e) {
        this.setState({routeState: e.detail.state})
    }

    onScaffoldProgressChange(e) {
        this.setState({loadProgress: e.detail.loadProgress})
    }

    onScaffoldFailed(e) {
        this.setState({scaffoldedError: 1, scaffoldedErrorMessage: e.detail.message})
    }

    onSettingChange(e) {
        if (e.detail.setting === "thirdBox") {
            this.preciseLocationNudge()
        }
    }

    preciseLocationNudge() {
        if (this.settingsMgr.settings.thirdBox === "distancefromyou" && this.settingsMgr.settings.arrivalMethod === "geoapi" && !this.settingsMgr.settings.shownPreciseLocationNudge) {
            setTimeout(() => {
                fireEvent("alertShow", {"message": "For a more accurate distance from you metric, enable precise location in the localization tab of settings.", timeout: 10, severity: "success", nonblocking: false})
                this.settingsMgr.set("shownPreciseLocationNudge", true)
            }, 50)
        }
    }

    async componentDidMount() {
        // Leaflet loads synchronously - no API loader needed

        document.addEventListener("routeStateChange", this.onRouteStateChangeBound)
        document.addEventListener("scafProgressUpdate", this.onScaffoldProgressChangeBound)
        document.addEventListener("scafFailed", this.onScaffoldFailedBound)
        document.addEventListener("settingChanged", this.onSettingChangeBound)
        this.settingsMgr.change_body_darkmode()

        if (this.state.scaffolded === 0) {
            await this.dataMgr.dataMgrScaffold()
            this.setState({scaffolded: 1})
            this.geoMetrics.scaffold()
            //this.donateBanner.manuallyFireDonateBanner()
            this.shutdownBanner.fireShutdownBanner()
        }
    }

    componentWillUnmount() {
        document.removeEventListener("routeStateChange", this.onRouteStateChangeBound)
        document.removeEventListener("scafProgressUpdate", this.onScaffoldProgressChangeBound)
        document.removeEventListener("scafFailed", this.onScaffoldFailedBound)
        document.removeEventListener("settingChanged", this.onSettingChangeBound)
        this.settingsMgr.tearDown()
        this.dataMgr.dataMgrUnscaffold()
        this.setState({scaffolded: 0});
    }

    render() {
        if (this.state.scaffolded === 0) {
            if (this.state.scaffoldedError === 0) {
                return (
                    <div className='loader-row' style={{ width: "100%", height: "100%", position: "fixed" }}>
                        <div className='tracker-loadbar centered-textalign'>
                            <MDBProgress style={{ width: "100%", marginBottom: "20px"}}>
                                <MDBProgressBar width={this.state.loadProgress} valuemin={0} valuemax={100} />
                            </MDBProgress>
                            <span id="loader-text">Loading...</span>
                        </div> 
                    </div>
                )
            } else {
                return (
                    <div className='loader-row' style={{ width: "100%", height: "100%", position: "fixed" }}>
                        <div className="tracker-loadbar centered-textalign">
                            <Cancel sx={{ marginBottom: "10px" }} fontSize="large"/>
                            {this.state.scaffoldedErrorMessage}
                        </div>
                    </div>
                )
            }
        } else {
            if (process.env.REACT_APP_IS_SHUTDOWN === "true") {
                return (
                    <div className='countdown-div'>
                        <div style={{ zIndex: 5, position: "relative" }}>
                            <ButtonsBase dataMgr={this.dataMgr} settingsMgr={this.settingsMgr} geoMetrics={this.geoMetrics} />
                        </div>
                        <div style={{ zIndex: 2060, position: "relative" }}>
                            <AlertBox />
                        </div>
                        <ShutdownBase dataMgr={this.dataMgr} />
                    </div>
                )
            } else if (this.dataMgr.routeState === 0) {
                return (
                    <div className='countdown-div'>
                        <div style={{ zIndex: 5, position: "relative" }}>
                            <ButtonsBase dataMgr={this.dataMgr} settingsMgr={this.settingsMgr} geoMetrics={this.geoMetrics} />
                        </div>
                        <div style={{ zIndex: 2060, position: "relative" }}>
                            <AlertBox />
                        </div>
                        <CountdownBase dataMgr={this.dataMgr} />
                    </div>
                )
            } else {
                return (
                    <div>
                        <div style={{ zIndex: 0 }}>
                            <MapBase dataMgr={this.dataMgr} settingsMgr={this.settingsMgr} />
                            <ESDModal dataMgr={this.dataMgr} settingsMgr={this.settingsMgr} />
                        </div>
                        <div style={{ zIndex: 4, position: "relative", pointerEvents: "none" }}>
                            <MetricsBase dataMgr={this.dataMgr} settingsMgr={this.settingsMgr} geoMetrics={this.geoMetrics} />
                        </div>
                        <div style={{ zIndex: 5, position: "relative", pointerEvents: "auto" }}>
                            <ButtonsBase dataMgr={this.dataMgr} settingsMgr={this.settingsMgr} geoMetrics={this.geoMetrics} />
                        </div>
                        <div style={{ zIndex: 6 }}>
                            <ShutdownModal dataMgr={this.dataMgr} settingsMgr={this.settingsMgr} />
                        </div>
                        <div style={{ zIndex: 2060, position: "relative" }}>
                            <AlertBox />
                        </div>
                    </div>
                )
            }
        }
    }
}

export default TrackerBase