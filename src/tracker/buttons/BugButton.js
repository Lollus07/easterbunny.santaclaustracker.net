import { BugReport } from "@mui/icons-material";
import { MDBBtn, MDBModal, MDBModalContent, MDBModalDialog, MDBModalHeader, MDBModalTitle, MDBModalBody, MDBModalFooter } from "mdb-react-ui-kit";
import React, { useState } from "react";

export default function BugButton() {
    const [bugModal, setBugModal] = useState(false);

    const toggleBugModal = () => {
        setTimeout(() => {
            document.getElementById("bugModalDialog").scrollIntoView()
        }, bugModal ? 250 : 5)
        setBugModal(!bugModal)
    }

    return (
        <>
            <MDBBtn id="bugButton" onClick={toggleBugModal} style={{ marginTop: "8px", paddingTop: "8px !important", paddingBottom: "8px !important", paddingRight: "22px !important", pointerEvents: "auto" }} title="Click to report a bug">
                <BugReport fontSize="small" style={{ position: "relative", bottom: "0.1rem" }}></BugReport>
                <span style={{ fontSize: "15px", position: "relative", top: "0.04rem", left: "0.16rem" }}>Report a bug</span>
            </MDBBtn>
            <MDBModal id="bugModal" appendToBody show={bugModal} setShow={setBugModal} tabIndex='-1'>
                <MDBModalDialog id="bugModalDialog">
                    <MDBModalContent>
                        <MDBModalHeader>
                            <MDBModalTitle>Report a bug</MDBModalTitle>
                            <MDBBtn className='btn-close' color='none' onClick={toggleBugModal} title="Close"></MDBBtn>
                        </MDBModalHeader>
                        <MDBModalBody>
                            Have you encountered a problem or an error in the tracker? Help us improve!
                            <br></br><br></br>
                            You can send a detailed report directly via email to:
                            <br></br>
                            <a href="mailto:support@santaclaustracker.net" style={{ fontWeight: "bold" }}>support@santaclaustracker.net</a>
                            <hr></hr>
                            Please include a screenshot or a description of the steps to reproduce the problem. Thank you for your support!
                        </MDBModalBody>
                        <MDBModalFooter>
                            <MDBBtn color='secondary' onClick={toggleBugModal}>
                                Close
                            </MDBBtn>
                        </MDBModalFooter>
                    </MDBModalContent>
                </MDBModalDialog>
            </MDBModal>
        </>
    )
}
