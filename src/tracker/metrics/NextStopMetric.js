import { MDBCard, MDBCardBody, MDBCardText, MDBCardTitle } from "mdb-react-ui-kit"
import React from "react"
//import "../../../node_modules/flag-icons/css/flag-icons.min.css";
// NOTE: We are now using flag icons from CDNJS instead of locally.
import MetricBoxCounter from "./MetricBoxCounter";
import "./Metrics.css"

class NextStopMetric extends React.Component {
    constructor (props) {
        super(props);
        this.dataMgr = props.dataMgr;
        this.settingsMgr = props.settingsMgr;
        this.geoMetrics = props.geoMetrics;
        this.state = {
            nextStopInfo: this.dataMgr.getNextStopDetails(),
            metricsInfo: this.dataMgr.getMetrics(new Date().getTime() / 1000),
            workingTs: new Date().getTime() / 1000,
            mobileMetricsVisible: this.settingsMgr.settings.mobileMetricsVisible,
            metricVisible: this.settingsMgr.settings.thirdBox,
            flagsVisible: this.settingsMgr.settings.arrivalFlags,
            dfyMetric: this.geoMetrics.render_distancefromyou(new Date().getTime() / 1000),
            dfyHidden: this.settingsMgr.settings.dfyDisabled,
            units: this.settingsMgr.settings.units
        }
        this.mbc = new MetricBoxCounter({settingsMgr: this.settingsMgr, context: "mm"})

        this.onRegularUpdateBound = this.onRegularUpdate.bind(this)
        this.onMapUpdateBound = this.onMapUpdate.bind(this)
        this.onStopStateChangeBound = this.onStopStateChange.bind(this)
        this.onSettingChangeBound = this.onSettingChange.bind(this)
    }

    onRegularUpdate(e) {
        this.setState({workingTs: e.detail.ts, metricsInfo: this.dataMgr.getMetrics(e.detail.ts)})
    }

    onMapUpdate(e) {
        let workingTs = e.detail.ts
        let positiondata = this.dataMgr.getEasterBunnyPosition(workingTs)
        this.setState({dfyMetric: this.geoMetrics.render_distancefromyou(positiondata)})
    }

    onStopStateChange(e) {
        // We do not call onRegularUpdate because we want all the state changes to be done in one go
        this.setState({workingTs: e.detail.ts, metricsInfo: this.dataMgr.getMetrics(e.detail.ts), nextStopInfo: this.dataMgr.getNextStopDetails()})
    }

    onSettingChange(e) {
        if (e.detail.setting === "thirdBox") {
            this.setState({metricVisible: this.settingsMgr.settings.thirdBox})
        } else if (e.detail.setting === "arrivalFlags") {
            this.setState({flagsVisible: this.settingsMgr.settings.arrivalFlags})
        } else if (e.detail.setting === "mobileMetricsVisible") {
            this.setState({mobileMetricsVisible: this.settingsMgr.settings.mobileMetricsVisible})
        } else if (e.detail.setting === "dfyDisabled") {
            this.setState({dfyHidden: this.settingsMgr.settings.dfyDisabled})
        } else if (e.detail.setting === "units") {
            this.setState({units: this.settingsMgr.settings.units})
        }
    }

    componentDidMount() {
        document.addEventListener("regularUpdate", this.onRegularUpdateBound)
        document.addEventListener("stopArrival", this.onStopStateChangeBound)
        document.addEventListener("stopArrival", this.onMapUpdateBound)
        document.addEventListener("stopDeparture", this.onStopStateChangeBound)
        document.addEventListener("stopDeparture", this.onMapUpdateBound)
        document.addEventListener("settingChanged", this.onSettingChangeBound)
        document.addEventListener("mapUpdate", this.onMapUpdateBound)
    }

    componentWillUnmount() {
        document.removeEventListener("regularUpdate", this.onRegularUpdateBound)
        document.removeEventListener("stopArrival", this.onStopStateChangeBound)
        document.removeEventListener("stopArrival", this.onMapUpdateBound)
        document.removeEventListener("stopDeparture", this.onStopStateChangeBound)
        document.removeEventListener("stopDeparture", this.onMapUpdateBound)
        document.removeEventListener("settingChanged", this.onSettingChangeBound)
        document.removeEventListener("mapUpdate", this.onMapUpdateBound)
    }

    renderTitle() {
        if (this.dataMgr.routeState === 2 && this.dataMgr.nextStopState === 0) {
            return "Next stop"
        } else if (this.dataMgr.routeState === 2 && this.dataMgr.nextStopState === 1) {
            return "Current stop"
        } else if (this.dataMgr.routeState === 3) {
            return "Next stop"
        }
    }

    renderDurationText(duration) {
        if (duration < 0) {
            duration = 0
        }
        duration = Math.floor(duration)
        let rendertext = `${duration % 60} second${duration % 60 !== 1 ? "s" : ""}`
        if (duration >= 60) {
            rendertext = `${Math.floor(duration / 60)} minute${duration >= 120 ? "s" : ""}, ` + rendertext
        }

        return rendertext
    }

    renderFlag() {
        if (this.settingsMgr.settings.arrivalFlags && this.state.nextStopInfo.countrycode !== "zz") {
            return (
                <>
                <i className={"fi fi-" + this.state.nextStopInfo.countrycode}></i>&nbsp;&nbsp;
                </>
            )
        }
    }

    renderText(workingTs) {
        if (this.dataMgr.routeState === 3) {
            return "The Easter Bunny has returned home safely. Thank you for tracking with us!"
        }

        let stopname;
        if (this.state.nextStopInfo.region !== "") {
            stopname = this.state.nextStopInfo.city + ", " + this.state.nextStopInfo.region
        } else {
            stopname = this.state.nextStopInfo.city
        }
        
        let duration = 0
        if (this.dataMgr.nextStopState === 0) {
            duration = this.state.nextStopInfo.unixarrival - workingTs
        } else if (this.dataMgr.nextStopState === 1) {
            duration = this.state.nextStopInfo.unixdeparture - workingTs
        }

        let durationtext = this.renderDurationText(duration)

        return (
            <>
            <span>
                {this.renderFlag()}{stopname}{this.dataMgr.nextStopState === 0 ? " in " : ", departing in "}{durationtext}
                {this.state.nextStopInfo.countrycode === "ps" || this.state.nextStopInfo.countrycode === "il" ? (<><br></br><b>Ceasefire now. Free Palestine&nbsp;</b><i class='fi fi-ps'></i></>) : ""}
            </span>
            </>
        )
    }

    renderMobileMetrics() {
        if (this.state.mobileMetricsVisible) {
            return (
                <p className="mobileMetrics">
                    {this.mbc.render(this.state.metricVisible, this.state.metricsInfo, this.state.dfyMetric, this.state.dfyHidden, this.state.units)}
                </p>
            )
        } else {
            return <></>
        }
    }

    render() {
        return (
            <>
                <MDBCard className='shadow-3' style={{ pointerEvents: "auto" }}>
                    <MDBCardBody>
                        <MDBCardTitle>
                            {this.renderTitle()}
                        </MDBCardTitle>
                        <MDBCardText>
                            {this.renderText(this.state.workingTs)}
                            <div>
                                {this.renderMobileMetrics()}
                            </div>
                            {this.geoMetrics.render_arrivaltext()}
                        </MDBCardText>
                    </MDBCardBody>
                </MDBCard>
            </>
        )
    }

}

export default NextStopMetric