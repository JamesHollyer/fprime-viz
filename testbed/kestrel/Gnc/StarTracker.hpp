// ======================================================================
// \title  StarTracker.hpp
// \brief  hpp file for StarTracker component implementation class
// ======================================================================

#ifndef Gnc_StarTracker_HPP
#define Gnc_StarTracker_HPP

#include "Gnc/StarTrackerComponentAc.hpp"

namespace Gnc {

class StarTracker final : public StarTrackerComponentBase {

public:
  // ----------------------------------------------------------------------
  // Component construction and destruction
  // ----------------------------------------------------------------------

  //! Construct StarTracker object
  StarTracker(const char *const compName //!< The component name
  );

  //! Destroy StarTracker object
  ~StarTracker();

private:
  // ----------------------------------------------------------------------
  // Handler implementations for typed input ports
  // ----------------------------------------------------------------------

  //! Handler implementation for modeIn
  //!
  //! Mode from the mode manager (tracker is off in safe mode)
  void modeIn_handler(FwIndexType portNum, //!< The port number
                      const Fsw::Mode &newMode,
                      const Fsw::Mode &previousMode) override;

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

  //! Handler implementation for command CAPTURE_DIAGNOSTIC
  //!
  //! Take a full-frame diagnostic image
  void CAPTURE_DIAGNOSTIC_cmdHandler(FwOpcodeType opCode, //!< The opcode
                                     U32 cmdSeq //!< The command sequence number
                                     ) override;

private:
  bool m_enabled = false;  //!< The tracker is off in safe mode
  U32 m_ticks = 0;         //!< Cycles since boot
};

} // namespace Gnc

#endif
