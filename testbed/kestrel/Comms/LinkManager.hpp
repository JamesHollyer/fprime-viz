// ======================================================================
// \title  LinkManager.hpp
// \brief  hpp file for LinkManager component implementation class
// ======================================================================

#ifndef Comms_LinkManager_HPP
#define Comms_LinkManager_HPP

#include "Comms/LinkManagerComponentAc.hpp"

namespace Comms {

class LinkManager final : public LinkManagerComponentBase {

public:
  // ----------------------------------------------------------------------
  // Component construction and destruction
  // ----------------------------------------------------------------------

  //! Construct LinkManager object
  LinkManager(const char *const compName //!< The component name
  );

  //! Destroy LinkManager object
  ~LinkManager();

private:
  // ----------------------------------------------------------------------
  // Handler implementations for typed input ports
  // ----------------------------------------------------------------------

  //! Handler implementation for attitudeIn
  //!
  //! Attitude, used to check antenna pointing
  void attitudeIn_handler(FwIndexType portNum, //!< The port number
                          F64 q0, F64 q1, F64 q2, F64 q3, F32 rateX, F32 rateY,
                          F32 rateZ, bool converged) override;

  //! Handler implementation for linkStatusIn
  void linkStatusIn_handler(FwIndexType portNum, //!< The port number
                            bool locked, F32 rssiDbm) override;

  //! Handler implementation for modeIn
  void modeIn_handler(FwIndexType portNum, //!< The port number
                      const Fsw::Mode &newMode,
                      const Fsw::Mode &previousMode) override;

  //! Handler implementation for pingIn
  //!
  //! Ping input from the health monitor
  void pingIn_handler(FwIndexType portNum, //!< The port number
                      U32 key              //!< Value to return to pinger
                      ) override;

  //! Handler implementation for powerStateIn
  void powerStateIn_handler(FwIndexType portNum, //!< The port number
                            F32 stateOfCharge, F32 marginW,
                            bool inEclipse) override;

  //! Handler implementation for schedIn
  void schedIn_handler(FwIndexType portNum, //!< The port number
                       U32 context          //!< The call order
                       ) override;

private:
  bool m_locked = false;     //!< S-band link is locked
  bool m_started = false;    //!< Radios have been requested from the EPS
  U32 m_sinceContact = 0;    //!< Seconds since the last ground contact
};

} // namespace Comms

#endif
