// ======================================================================
// \title  OrbitPropagator.hpp
// \brief  hpp file for OrbitPropagator component implementation class
// ======================================================================

#ifndef Gnc_OrbitPropagator_HPP
#define Gnc_OrbitPropagator_HPP

#include "Gnc/OrbitPropagatorComponentAc.hpp"

namespace Gnc {

class OrbitPropagator final : public OrbitPropagatorComponentBase {

public:
  // ----------------------------------------------------------------------
  // Component construction and destruction
  // ----------------------------------------------------------------------

  //! Construct OrbitPropagator object
  OrbitPropagator(const char *const compName //!< The component name
  );

  //! Destroy OrbitPropagator object
  ~OrbitPropagator();

private:
  // ----------------------------------------------------------------------
  // Handler implementations for typed input ports
  // ----------------------------------------------------------------------

  //! Handler implementation for fixIn
  void fixIn_handler(FwIndexType portNum, //!< The port number
                     F64 posX, F64 posY, F64 posZ, F64 velX, F64 velY, F64 velZ,
                     U8 numSats) override;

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

private:
  // ----------------------------------------------------------------------
  // Handler implementations for commands
  // ----------------------------------------------------------------------

  //! Handler implementation for command LOAD_TLE
  //!
  //! Upload a two-line element set
  void LOAD_TLE_cmdHandler(FwOpcodeType opCode, //!< The opcode
                           U32 cmdSeq,          //!< The command sequence number
                           const Fw::CmdStringArg &line1,
                           const Fw::CmdStringArg &line2) override;

private:
  F64 m_angle = 0.0;  //!< Orbit angle, radians
};

} // namespace Gnc

#endif
