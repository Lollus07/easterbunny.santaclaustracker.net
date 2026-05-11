import { RecordVoiceOver, VoiceOverOff, Error } from "@mui/icons-material";
import { MDBBtn, MDBSpinner } from "mdb-react-ui-kit";
import React from "react";
import "./ESDAudio.css"
import fireEvent from "../../../utils/fireEvent";
import { acceptableLocales } from "./consts";

// Uses the browser's built-in Web Speech API (speechSynthesis) instead of
// pre-recorded AWS Polly MP3 files. Works offline, no API key needed.

class ESDAudio extends React.Component {
    constructor(props) {
        super(props);
        this.settingsMgr = props.settingsMgr
        this.dataMgr = props.dataMgr
        this.state = {
            audioPlaying: false,
            loading: false,
            errored: false,
            cannotPlayAudio: false,
            fqn: undefined
        }
        
        this.acceptableLocales = acceptableLocales
        this.utterance = null;
        this.timeoutErrorTimeout = undefined;
        this.clearErrorStateTimeout = undefined;
    }

    initializeAudioElement() {
        if (!window.speechSynthesis) {
            this.setState({cannotPlayAudio: true, errored: true})
            fireEvent("alertShow", {"message": "Your browser does not support text-to-speech.", "timeout": 7.5, "severity": "danger", "nonblocking": false})
            return
        }

        this.workingLocale = this.settingsMgr.get("pronunciationLocale")
        if (this.workingLocale === "automatic") {
            if (this.acceptableLocales.indexOf(navigator.language) !== -1) {
                this.workingLocale = navigator.language
            } else {
                this.workingLocale = "en-US"
            }
        }

        clearTimeout(this.timeoutErrorTimeout)
        clearTimeout(this.clearErrorStateTimeout)
        this.setState({loading: true, errored: false})

        // Cancel any current speech
        window.speechSynthesis.cancel()

        this.utterance = new SpeechSynthesisUtterance(this.state.fqn)
        this.utterance.lang = this.workingLocale
        this.utterance.rate = this.settingsMgr.get("pronunciationPlaybackSpeed")

        // Try to find a matching voice
        const voices = window.speechSynthesis.getVoices()
        const matchingVoice = voices.find(v => v.lang === this.workingLocale) ||
                              voices.find(v => v.lang.startsWith(this.workingLocale.split('-')[0]))
        if (matchingVoice) {
            this.utterance.voice = matchingVoice
        }

        this.utterance.onstart = () => {
            this.setState({loading: false, audioPlaying: true})
        }

        this.utterance.onend = () => {
            this.setState({audioPlaying: false})
        }

        this.utterance.onerror = (event) => {
            if (event.error === 'canceled') return  // Don't show error for intentional cancels
            fireEvent("alertShow", {"message": "Text-to-speech error: " + event.error, "timeout": 7.5, "severity": "danger", "nonblocking": false})
            this.setState({errored: true, loading: false})
            clearTimeout(this.clearErrorStateTimeout)
            this.clearErrorStateTimeout = setTimeout(() => {
                this.setState({errored: false})
            }, 7500)
        }

        window.speechSynthesis.speak(this.utterance)

        // If still loading after 10 seconds, error out
        this.timeoutErrorTimeout = setTimeout(() => {
            if (this.state.loading) {
                window.speechSynthesis.cancel()
                fireEvent("alertShow", {"message": "Text-to-speech timed out.", "timeout": 7.5, "severity": "danger", "nonblocking": false})
                this.setState({loading: false, errored: true})
                clearTimeout(this.clearErrorStateTimeout)
                this.clearErrorStateTimeout = setTimeout(() => {
                    this.setState({errored: false})
                }, 7500)
            }
        }, 10000)
    }

    onButtonClick() {
        if (this.state.cannotPlayAudio || this.state.errored) {
            return
        } else if (!this.state.audioPlaying && this.utterance === null) {
            this.initializeAudioElement()
        } else if (!this.state.audioPlaying && this.utterance !== null) {
            // Re-speak the same text
            this.initializeAudioElement()
        } else if (this.state.audioPlaying) {
            window.speechSynthesis.cancel()
            this.setState({audioPlaying: false})
        }
    }

    onESDLaunch(e) {
        if (window.speechSynthesis) {
            window.speechSynthesis.cancel()
        }
        this.utterance = null;

        let stopData = this.dataMgr.getStopInfo(e.detail.index)

        this.setState({
            fqn: stopData.city + ", " + stopData.region,
            audioPlaying: false,
            loading: false,
            errored: false
        })

        clearTimeout(this.clearErrorStateTimeout)
        clearTimeout(this.timeoutErrorTimeout)
    }

    componentDidMount() {
        document.addEventListener("esdLaunch", this.onESDLaunch.bind(this))
        document.addEventListener("esdLaunch_tap", this.onESDLaunch.bind(this))
        // Pre-load voices (some browsers load them asynchronously)
        if (window.speechSynthesis) {
            window.speechSynthesis.getVoices()
        }
    }

    componentWillUnmount() {
        document.removeEventListener("esdLaunch", this.onESDLaunch.bind(this))
        document.removeEventListener("esdLaunch_tap", this.onESDLaunch.bind(this))
        if (window.speechSynthesis) {
            window.speechSynthesis.cancel()
        }
    }

    shouldComponentUpdate(nextProps, nextState) {
        if (!nextProps.esdModalVisible && this.state.audioPlaying) {
            if (window.speechSynthesis) window.speechSynthesis.cancel()
            this.utterance = null
            this.setState({audioPlaying: false})
        }
        return true
    }

    renderButtonTitle() {
        if (this.state.loading) {
            return "Voice is loading"
        } else if (this.state.audioPlaying) {
            return "Click to stop listening to the pronunciation of this city"
        } else if (this.state.cannotPlayAudio) {
            return "Error: Your browser does not support text-to-speech"
        } else if (this.state.errored) {
            return "Failed to speak. Please try again."
        } else {
            return "Click to listen to the pronunciation of this city"
        }
    }

    renderButtonIcon() {
        if (this.state.loading) {
            return (<MDBSpinner size='sm' />)
        } else if (this.state.audioPlaying) {
            return (<VoiceOverOff fontSize="small" />)
        } else if (this.state.errored) {
            return (<Error fontSize="small" />)
        } else {
            return (<RecordVoiceOver fontSize="small" />)
        }
    }

    render() {
        return (
            <MDBBtn className={this.state.loading ? "esdAudio-loading" : "esdAudio"} color='secondary' onClick={() => {this.onButtonClick()}} title={this.renderButtonTitle()}>
                {this.renderButtonIcon()}
            </MDBBtn>
        )
    }
}

export default ESDAudio