// ======================================================================
// \title  MomentumManager.cpp
// \brief  cpp file for MomentumManager component implementation class
// ======================================================================

#include "Gnc/MomentumManager.hpp"

#include <cmath>

namespace Gnc {

// ----------------------------------------------------------------------
// Component construction and destruction
// ----------------------------------------------------------------------

MomentumManager ::MomentumManager(const char *const compName)
    : MomentumManagerComponentBase(compName) {}

MomentumManager ::~MomentumManager() {}

// ----------------------------------------------------------------------
// Handler implementations for typed input ports
// ----------------------------------------------------------------------

void MomentumManager ::fieldIn_handler(FwIndexType portNum, F64 x, F64 y,
                                       F64 z) {
}

void MomentumManager ::pingIn_handler(FwIndexType portNum, U32 key) {
  this->pingOut_out(0, key);
}

void MomentumManager ::schedIn_handler(FwIndexType portNum, U32 context) {
  while (this->doDispatch() == Fw::QueuedComponentBase::MSG_DISPATCH_OK) {
  }
  this->m_ticks++;
  // Net momentum of the pyramid along the body axes, in mNms
  const F32 k = 0.002f;
  const F32 hx = k * (this->m_speed[0] - this->m_speed[2]);
  const F32 hy = k * (this->m_speed[1] - this->m_speed[3]);
  const F32 hz = k * (this->m_speed[0] + this->m_speed[1] + this->m_speed[2] + this->m_speed[3]) * 0.5f;
  this->momentumDumpOut_out(0, hx, hy, hz);
  if (this->m_ticks % 10 == 0) {
    this->tlmWrite_StoredMomentum(std::sqrt(hx * hx + hy * hy + hz * hz));
  }
}

void MomentumManager ::speedIn_handler(FwIndexType portNum, F32 rpm) {
  this->m_speed[portNum] = rpm;
}

} // namespace Gnc
