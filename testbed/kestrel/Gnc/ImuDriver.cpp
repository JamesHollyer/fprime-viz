// ======================================================================
// \title  ImuDriver.cpp
// \brief  cpp file for ImuDriver component implementation class
// ======================================================================

#include "Gnc/ImuDriver.hpp"

#include <cmath>

namespace Gnc {

// ----------------------------------------------------------------------
// Component construction and destruction
// ----------------------------------------------------------------------

ImuDriver ::ImuDriver(const char *const compName)
    : ImuDriverComponentBase(compName) {}

ImuDriver ::~ImuDriver() {}

// ----------------------------------------------------------------------
// Handler implementations for typed input ports
// ----------------------------------------------------------------------

void ImuDriver ::schedIn_handler(FwIndexType portNum, U32 context) {
  this->m_samples++;
  // Simulated sensor: slow tumble plus a little noise-like ripple
  const F32 t = static_cast<F32>(this->m_samples) * 0.1f;
  const F32 gx = 0.002f * std::sin(0.05f * t);
  const F32 gy = 0.002f * std::cos(0.04f * t);
  const F32 gz = 0.0011f + 0.0003f * std::sin(0.7f * t);
  this->imuOut_out(0, gx, gy, gz, 0.0f, 0.0f, 0.0f);
  if (this->m_samples % 10 == 0) {
    this->tlmWrite_SampleCount(this->m_samples);
  }
}

// ----------------------------------------------------------------------
// Handler implementations for commands
// ----------------------------------------------------------------------

void ImuDriver ::RESET_cmdHandler(FwOpcodeType opCode, U32 cmdSeq) {
  this->m_samples = 0;
  this->cmdResponse_out(opCode, cmdSeq, Fw::CmdResponse::OK);
}

} // namespace Gnc
