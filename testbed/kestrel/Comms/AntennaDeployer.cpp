// ======================================================================
// \title  AntennaDeployer.cpp
// \brief  cpp file for AntennaDeployer component implementation class
// ======================================================================

#include "Comms/AntennaDeployer.hpp"

#include <cmath>

namespace Comms {

// ----------------------------------------------------------------------
// Component construction and destruction
// ----------------------------------------------------------------------

AntennaDeployer ::AntennaDeployer(const char *const compName)
    : AntennaDeployerComponentBase(compName) {}

AntennaDeployer ::~AntennaDeployer() {}

// ----------------------------------------------------------------------
// Handler implementations for typed input ports
// ----------------------------------------------------------------------

void AntennaDeployer ::schedIn_handler(FwIndexType portNum, U32 context) {
  if (this->m_burnCycles > 0) {
    this->m_burnCycles--;
    if (this->m_burnCycles == 0) {
      (void)this->burnWireOut_out(0, Fw::Logic::LOW);
      this->m_deployed = true;
    }
  }
  this->tlmWrite_Deployed(this->m_deployed);
}

// ----------------------------------------------------------------------
// Handler implementations for commands
// ----------------------------------------------------------------------

void AntennaDeployer ::DEPLOY_cmdHandler(FwOpcodeType opCode, U32 cmdSeq) {
  (void)this->burnWireOut_out(0, Fw::Logic::HIGH);
  this->m_burnCycles = 1;
  this->cmdResponse_out(opCode, cmdSeq, Fw::CmdResponse::OK);
}

} // namespace Comms
