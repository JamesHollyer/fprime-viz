// ======================================================================
// \title  GuidanceManager.cpp
// \brief  cpp file for GuidanceManager component implementation class
// ======================================================================

#include "Gnc/GuidanceManager.hpp"

#include <cmath>

namespace Gnc {

// ----------------------------------------------------------------------
// Component construction and destruction
// ----------------------------------------------------------------------

GuidanceManager ::GuidanceManager(const char *const compName)
    : GuidanceManagerComponentBase(compName) {}

GuidanceManager ::~GuidanceManager() {}

// ----------------------------------------------------------------------
// Handler implementations for typed input ports
// ----------------------------------------------------------------------

void GuidanceManager ::attitudeIn_handler(FwIndexType portNum, F64 q0, F64 q1,
                                          F64 q2, F64 q3, F32 rateX, F32 rateY,
                                          F32 rateZ, bool converged) {
}

void GuidanceManager ::modeIn_handler(FwIndexType portNum,
                                      const Fsw::Mode &newMode,
                                      const Fsw::Mode &previousMode) {
  this->m_mode = newMode;
}

void GuidanceManager ::orbitIn_handler(FwIndexType portNum, F64 posX, F64 posY,
                                       F64 posZ, F64 velX, F64 velY, F64 velZ,
                                       bool inEclipse) {
}

void GuidanceManager ::pingIn_handler(FwIndexType portNum, U32 key) {
  this->pingOut_out(0, key);
}

void GuidanceManager ::schedIn_handler(FwIndexType portNum, U32 context) {
  this->m_ticks++;
  // Safe and detumble hold the current attitude; other modes track a slowly rotating target
  const bool tracking = (this->m_mode != Fsw::Mode::SAFE) && (this->m_mode != Fsw::Mode::DETUMBLE);
  const F64 yaw = tracking ? static_cast<F64>(this->m_ticks) * 0.1 * 0.0011 : 0.0;
  this->targetOut_out(0, std::cos(yaw / 2.0), 0.0, 0.0, std::sin(yaw / 2.0), tracking ? 0.5f : 0.0f);
  if (this->m_ticks % 10 == 0) {
    this->tlmWrite_GuidanceMode(static_cast<U8>(this->m_mode.e));
  }
}

// ----------------------------------------------------------------------
// Handler implementations for commands
// ----------------------------------------------------------------------

void GuidanceManager ::POINT_AT_cmdHandler(FwOpcodeType opCode, U32 cmdSeq,
                                           F64 latDeg, F64 lonDeg) {
  this->cmdResponse_out(opCode, cmdSeq, Fw::CmdResponse::OK);
}

} // namespace Gnc
