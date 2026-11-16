// ======================================================================
// \title  AttitudeController.cpp
// \brief  cpp file for AttitudeController component implementation class
// ======================================================================

#include "Gnc/AttitudeController.hpp"

#include <cmath>

namespace Gnc {

// ----------------------------------------------------------------------
// Component construction and destruction
// ----------------------------------------------------------------------

AttitudeController ::AttitudeController(const char *const compName)
    : AttitudeControllerComponentBase(compName) {}

AttitudeController ::~AttitudeController() {}

// ----------------------------------------------------------------------
// Handler implementations for typed input ports
// ----------------------------------------------------------------------

void AttitudeController ::attitudeIn_handler(FwIndexType portNum, F64 q0,
                                             F64 q1, F64 q2, F64 q3, F32 rateX,
                                             F32 rateY, F32 rateZ,
                                             bool converged) {
  this->m_yaw = 2.0 * std::atan2(q3, q0);
  this->m_rateZ = rateZ;
}

void AttitudeController ::momentumDumpIn_handler(FwIndexType portNum, F32 x,
                                                 F32 y, F32 z) {
  this->m_dump[0] = x;
  this->m_dump[1] = y;
  this->m_dump[2] = z;
}

void AttitudeController ::pingIn_handler(FwIndexType portNum, U32 key) {
  this->pingOut_out(0, key);
}

void AttitudeController ::schedIn_handler(FwIndexType portNum, U32 context) {
  this->m_ticks++;
  const F32 errorRad = static_cast<F32>(this->m_targetYaw - this->m_yaw);
  const F32 errorDeg = errorRad * 57.29578f;
  if (this->m_enabled) {
    Fw::ParamValid valid;
    const F32 kp = this->paramGet_KP(valid);
    const F32 kd = this->paramGet_KD(valid);
    const F32 torque = 0.001f * (kp * errorRad - kd * this->m_rateZ);
    for (FwIndexType i = 0; i < this->getNum_torqueOut_OutputPorts(); i++) {
      if (this->isConnected_torqueOut_OutputPort(i)) {
        // Wheels are in a pyramid: alternate the sign so the net momentum stays near zero
        this->torqueOut_out(i, (i % 2 == 0) ? torque : -torque);
      }
    }
    for (FwIndexType i = 0; i < this->getNum_dipoleOut_OutputPorts(); i++) {
      if (this->isConnected_dipoleOut_OutputPort(i)) {
        this->dipoleOut_out(i, this->m_dump[i] * 0.1f);
      }
    }
  }
  if (this->m_ticks % 10 == 0) {
    this->tlmWrite_PointingErrorDeg(errorDeg);
    if (std::fabs(errorDeg) > 5.0f && this->m_ticks % 600 == 0) {
      this->log_WARNING_LO_PointingErrorHigh(errorDeg);
    }
  }
}

void AttitudeController ::targetIn_handler(FwIndexType portNum, F64 q0, F64 q1,
                                           F64 q2, F64 q3, F32 slewRate) {
  this->m_targetYaw = 2.0 * std::atan2(q3, q0);
}

// ----------------------------------------------------------------------
// Handler implementations for commands
// ----------------------------------------------------------------------

void AttitudeController ::SET_ENABLED_cmdHandler(FwOpcodeType opCode,
                                                 U32 cmdSeq, bool enabled) {
  this->m_enabled = enabled;
  this->cmdResponse_out(opCode, cmdSeq, Fw::CmdResponse::OK);
}

} // namespace Gnc
