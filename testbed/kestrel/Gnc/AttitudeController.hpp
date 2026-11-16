// ======================================================================
// \title  AttitudeController.hpp
// \brief  hpp file for AttitudeController component implementation class
// ======================================================================

#ifndef Gnc_AttitudeController_HPP
#define Gnc_AttitudeController_HPP

#include "Gnc/AttitudeControllerComponentAc.hpp"

namespace Gnc {

class AttitudeController final : public AttitudeControllerComponentBase {

public:
  // ----------------------------------------------------------------------
  // Component construction and destruction
  // ----------------------------------------------------------------------

  //! Construct AttitudeController object
  AttitudeController(const char *const compName //!< The component name
  );

  //! Destroy AttitudeController object
  ~AttitudeController();

private:
  // ----------------------------------------------------------------------
  // Handler implementations for typed input ports
  // ----------------------------------------------------------------------

  //! Handler implementation for attitudeIn
  void attitudeIn_handler(FwIndexType portNum, //!< The port number
                          F64 q0, F64 q1, F64 q2, F64 q3, F32 rateX, F32 rateY,
                          F32 rateZ, bool converged) override;

  //! Handler implementation for momentumDumpIn
  void momentumDumpIn_handler(FwIndexType portNum, //!< The port number
                              F32 x, F32 y, F32 z) override;

  //! Handler implementation for pingIn
  //!
  //! Ping input from the health monitor
  void pingIn_handler(FwIndexType portNum, //!< The port number
                      U32 key              //!< Value to return to pinger
                      ) override;

  //! Handler implementation for schedIn
  void schedIn_handler(FwIndexType portNum, //!< The port number
                       U32 context          //!< The call order
                       ) override;

  //! Handler implementation for targetIn
  void targetIn_handler(FwIndexType portNum, //!< The port number
                        F64 q0, F64 q1, F64 q2, F64 q3, F32 slewRate) override;

private:
  // ----------------------------------------------------------------------
  // Handler implementations for commands
  // ----------------------------------------------------------------------

  //! Handler implementation for command SET_ENABLED
  //!
  //! Enable or disable closed-loop control
  void SET_ENABLED_cmdHandler(FwOpcodeType opCode, //!< The opcode
                              U32 cmdSeq, //!< The command sequence number
                              bool enabled) override;

private:
  bool m_enabled = true;      //!< Closed-loop control enabled
  F64 m_yaw = 0.0;            //!< Estimated yaw, radians
  F64 m_targetYaw = 0.0;      //!< Target yaw, radians
  F32 m_rateZ = 0.0f;         //!< Estimated yaw rate
  F32 m_dump[3] = {0.0f, 0.0f, 0.0f};  //!< Requested momentum dump
  U32 m_ticks = 0;            //!< Cycles since boot
};

} // namespace Gnc

#endif
