// ======================================================================
// \title  AttitudeEstimator.cpp
// \brief  cpp file for AttitudeEstimator component implementation class
// ======================================================================

#include "Gnc/AttitudeEstimator.hpp"

#include <cmath>

namespace Gnc {

// ----------------------------------------------------------------------
// Component construction and destruction
// ----------------------------------------------------------------------

AttitudeEstimator ::AttitudeEstimator(const char *const compName)
    : AttitudeEstimatorComponentBase(compName) {}

AttitudeEstimator ::~AttitudeEstimator() {}

// ----------------------------------------------------------------------
// Handler implementations for typed input ports
// ----------------------------------------------------------------------

void AttitudeEstimator ::fieldIn_handler(FwIndexType portNum, F64 x, F64 y,
                                         F64 z) {
}

void AttitudeEstimator ::imuIn_handler(FwIndexType portNum, F32 gyroX,
                                       F32 gyroY, F32 gyroZ, F32 accelX,
                                       F32 accelY, F32 accelZ) {
  this->m_rate[0] = gyroX;
  this->m_rate[1] = gyroY;
  this->m_rate[2] = gyroZ;
}

void AttitudeEstimator ::orbitIn_handler(FwIndexType portNum, F64 posX,
                                         F64 posY, F64 posZ, F64 velX, F64 velY,
                                         F64 velZ, bool inEclipse) {
}

void AttitudeEstimator ::pingIn_handler(FwIndexType portNum, U32 key) {
  this->pingOut_out(0, key);
}

void AttitudeEstimator ::schedIn_handler(FwIndexType portNum, U32 context) {
  this->m_ticks++;
  this->m_yaw += static_cast<F64>(this->m_rate[2]) * 0.1;
  const F64 q0 = std::cos(this->m_yaw / 2.0);
  const F64 q3 = std::sin(this->m_yaw / 2.0);
  for (FwIndexType i = 0; i < this->getNum_attitudeOut_OutputPorts(); i++) {
    if (this->isConnected_attitudeOut_OutputPort(i)) {
      this->attitudeOut_out(i, q0, 0.0, 0.0, q3, this->m_rate[0], this->m_rate[1], this->m_rate[2], this->m_converged);
    }
  }
  if (this->m_ticks % 10 == 0) {
    this->tlmWrite_Converged(this->m_converged);
  }
}

void AttitudeEstimator ::starIn_handler(FwIndexType portNum, F64 q0, F64 q1,
                                        F64 q2, F64 q3, bool valid) {
  if (valid) {
    this->m_yaw = 2.0 * std::atan2(q3, q0);
    this->m_converged = true;
  }
}

void AttitudeEstimator ::sunIn_handler(FwIndexType portNum, F64 x, F64 y,
                                       F64 z) {
}

// ----------------------------------------------------------------------
// Handler implementations for commands
// ----------------------------------------------------------------------

void AttitudeEstimator ::REINIT_cmdHandler(FwOpcodeType opCode, U32 cmdSeq) {
  this->m_converged = false;
  this->cmdResponse_out(opCode, cmdSeq, Fw::CmdResponse::OK);
}

} // namespace Gnc
