// ======================================================================
// \title  XBandTransmitter.cpp
// \brief  cpp file for XBandTransmitter component implementation class
// ======================================================================

#include "Comms/XBandTransmitter.hpp"

#include <cmath>

namespace Comms {

// ----------------------------------------------------------------------
// Component construction and destruction
// ----------------------------------------------------------------------

XBandTransmitter ::XBandTransmitter(const char *const compName)
    : XBandTransmitterComponentBase(compName) {}

XBandTransmitter ::~XBandTransmitter() {}

// ----------------------------------------------------------------------
// Handler implementations for typed input ports
// ----------------------------------------------------------------------

void XBandTransmitter ::modeIn_handler(FwIndexType portNum,
                                       const Fsw::Mode &newMode,
                                       const Fsw::Mode &previousMode) {
  this->m_transmitting = (newMode == Fsw::Mode::DOWNLINK);
}

void XBandTransmitter ::pingIn_handler(FwIndexType portNum, U32 key) {
  this->pingOut_out(0, key);
}

void XBandTransmitter ::schedIn_handler(FwIndexType portNum, U32 context) {
  while (this->doDispatch() == Fw::QueuedComponentBase::MSG_DISPATCH_OK) {
  }
  // Simulated power amplifier: warms towards a level set by the transmit power, cools when off
  const F32 target = this->m_transmitting ? (20.0f + this->m_powerDbm) : 18.0f;
  this->m_paTempC += (target - this->m_paTempC) * 0.25f;
  this->tlmWrite_PaTempC(this->m_paTempC);
  const bool hot = this->m_paTempC > 60.0f;
  if (hot && !this->m_hot) {
    this->faultOut_out(0, 0x3402, Fsw::FaultSeverity::DEGRADED);
  }
  this->m_hot = hot;
}

// ----------------------------------------------------------------------
// Handler implementations for commands
// ----------------------------------------------------------------------

void XBandTransmitter ::SET_POWER_cmdHandler(FwOpcodeType opCode, U32 cmdSeq,
                                             F32 dBm) {
  this->m_powerDbm = dBm;
  this->cmdResponse_out(opCode, cmdSeq, Fw::CmdResponse::OK);
}

} // namespace Comms
