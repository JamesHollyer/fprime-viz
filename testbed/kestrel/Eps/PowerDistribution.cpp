// ======================================================================
// \title  PowerDistribution.cpp
// \brief  cpp file for PowerDistribution component implementation class
// ======================================================================

#include "Eps/PowerDistribution.hpp"

#include <cmath>

namespace Eps {

// ----------------------------------------------------------------------
// Component construction and destruction
// ----------------------------------------------------------------------

PowerDistribution ::PowerDistribution(const char *const compName)
    : PowerDistributionComponentBase(compName) {}

PowerDistribution ::~PowerDistribution() {}

// ----------------------------------------------------------------------
// Handler implementations for typed input ports
// ----------------------------------------------------------------------

void PowerDistribution ::switchIn_handler(FwIndexType portNum,
                                          const Eps::Channel &channel,
                                          bool enabled) {
  this->setSwitch(channel, enabled);
}

// ----------------------------------------------------------------------
// Handler implementations for commands
// ----------------------------------------------------------------------

void PowerDistribution ::SET_SWITCH_cmdHandler(FwOpcodeType opCode, U32 cmdSeq,
                                               const Eps::Channel &channel,
                                               bool enabled) {
  this->setSwitch(channel, enabled);
  this->cmdResponse_out(opCode, cmdSeq, Fw::CmdResponse::OK);
}

void PowerDistribution ::setSwitch(const Eps::Channel& channel, bool enabled) {
  const U8 bit = static_cast<U8>(1U << static_cast<U8>(channel.e));
  if (enabled) {
    this->m_states = static_cast<U8>(this->m_states | bit);
  } else {
    this->m_states = static_cast<U8>(this->m_states & static_cast<U8>(~bit));
  }
  this->tlmWrite_SwitchStates(this->m_states);
}

} // namespace Eps
