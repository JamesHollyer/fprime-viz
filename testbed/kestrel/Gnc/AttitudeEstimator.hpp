// ======================================================================
// \title  AttitudeEstimator.hpp
// \brief  hpp file for AttitudeEstimator component implementation class
// ======================================================================

#ifndef Gnc_AttitudeEstimator_HPP
#define Gnc_AttitudeEstimator_HPP

#include "Gnc/AttitudeEstimatorComponentAc.hpp"

namespace Gnc {

class AttitudeEstimator final : public AttitudeEstimatorComponentBase {

public:
  // ----------------------------------------------------------------------
  // Component construction and destruction
  // ----------------------------------------------------------------------

  //! Construct AttitudeEstimator object
  AttitudeEstimator(const char *const compName //!< The component name
  );

  //! Destroy AttitudeEstimator object
  ~AttitudeEstimator();

private:
  // ----------------------------------------------------------------------
  // Handler implementations for typed input ports
  // ----------------------------------------------------------------------

  //! Handler implementation for fieldIn
  void fieldIn_handler(FwIndexType portNum, //!< The port number
                       F64 x, F64 y, F64 z) override;

  //! Handler implementation for imuIn
  void imuIn_handler(FwIndexType portNum, //!< The port number
                     F32 gyroX, F32 gyroY, F32 gyroZ, F32 accelX, F32 accelY,
                     F32 accelZ) override;

  //! Handler implementation for orbitIn
  //!
  //! Orbit state for the field and sun models
  void orbitIn_handler(FwIndexType portNum, //!< The port number
                       F64 posX, F64 posY, F64 posZ, F64 velX, F64 velY,
                       F64 velZ, bool inEclipse) override;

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

  //! Handler implementation for starIn
  void starIn_handler(FwIndexType portNum, //!< The port number
                      F64 q0, F64 q1, F64 q2, F64 q3, bool valid) override;

  //! Handler implementation for sunIn
  void sunIn_handler(FwIndexType portNum, //!< The port number
                     F64 x, F64 y, F64 z) override;

private:
  // ----------------------------------------------------------------------
  // Handler implementations for commands
  // ----------------------------------------------------------------------

  //! Handler implementation for command REINIT
  //!
  //! Reinitialise the filter
  void REINIT_cmdHandler(FwOpcodeType opCode, //!< The opcode
                         U32 cmdSeq           //!< The command sequence number
                         ) override;

private:
  F64 m_yaw = 0.0;          //!< Integrated yaw, radians
  F32 m_rate[3] = {0.0f, 0.0f, 0.0f};  //!< Last body rates
  bool m_converged = false; //!< A star tracker fix has been taken
  U32 m_ticks = 0;          //!< Cycles since boot
};

} // namespace Gnc

#endif
