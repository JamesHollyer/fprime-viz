// ======================================================================
// \title  ModeManager.hpp
// \brief  hpp file for ModeManager component implementation class
// ======================================================================

#ifndef Fsw_ModeManager_HPP
#define Fsw_ModeManager_HPP

#include "Fsw/ModeManagerComponentAc.hpp"

namespace Fsw {

class ModeManager final : public ModeManagerComponentBase {

public:
  // ----------------------------------------------------------------------
  // Component construction and destruction
  // ----------------------------------------------------------------------

  //! Construct ModeManager object
  ModeManager(const char *const compName //!< The component name
  );

  //! Destroy ModeManager object
  ~ModeManager();

private:
  // ----------------------------------------------------------------------
  // Handler implementations for typed input ports
  // ----------------------------------------------------------------------

  //! Handler implementation for modeRequestIn
  //!
  //! Mode requests from fault protection and power management
  void modeRequestIn_handler(FwIndexType portNum, //!< The port number
                             const Fsw::Mode &requestedMode,
                             U32 reasonCode) override;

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

  //! Handler implementation for command SET_MODE
  //!
  //! Command a mode change
  void SET_MODE_cmdHandler(FwOpcodeType opCode, //!< The opcode
                           U32 cmdSeq,          //!< The command sequence number
                           const Fsw::Mode &newMode) override;

private:
  //! Change mode and tell every subscriber
  void setMode(const Fsw::Mode& newMode);

  Fsw::Mode m_mode = Fsw::Mode::SAFE;  //!< Current mission mode
  U32 m_ticks = 0;                     //!< Seconds since boot
  bool m_commanded = false;            //!< A mode was commanded or requested; stop the boot timeline
};

} // namespace Fsw

#endif
