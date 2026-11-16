// ======================================================================
// \title  GuidanceManager.hpp
// \brief  hpp file for GuidanceManager component implementation class
// ======================================================================

#ifndef Gnc_GuidanceManager_HPP
#define Gnc_GuidanceManager_HPP

#include "Gnc/GuidanceManagerComponentAc.hpp"

namespace Gnc {

class GuidanceManager final : public GuidanceManagerComponentBase {

public:
  // ----------------------------------------------------------------------
  // Component construction and destruction
  // ----------------------------------------------------------------------

  //! Construct GuidanceManager object
  GuidanceManager(const char *const compName //!< The component name
  );

  //! Destroy GuidanceManager object
  ~GuidanceManager();

private:
  // ----------------------------------------------------------------------
  // Handler implementations for typed input ports
  // ----------------------------------------------------------------------

  //! Handler implementation for attitudeIn
  void attitudeIn_handler(FwIndexType portNum, //!< The port number
                          F64 q0, F64 q1, F64 q2, F64 q3, F32 rateX, F32 rateY,
                          F32 rateZ, bool converged) override;

  //! Handler implementation for modeIn
  //!
  //! Mission mode from the mode manager
  void modeIn_handler(FwIndexType portNum, //!< The port number
                      const Fsw::Mode &newMode,
                      const Fsw::Mode &previousMode) override;

  //! Handler implementation for orbitIn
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

private:
  // ----------------------------------------------------------------------
  // Handler implementations for commands
  // ----------------------------------------------------------------------

  //! Handler implementation for command POINT_AT
  //!
  //! Point at a ground target
  void POINT_AT_cmdHandler(FwOpcodeType opCode, //!< The opcode
                           U32 cmdSeq,          //!< The command sequence number
                           F64 latDeg, F64 lonDeg) override;

private:
  Fsw::Mode m_mode = Fsw::Mode::SAFE;  //!< Mission mode
  U32 m_ticks = 0;                     //!< Cycles since boot
};

} // namespace Gnc

#endif
