// ======================================================================
// \title  GpsReceiver.hpp
// \brief  hpp file for GpsReceiver component implementation class
// ======================================================================

#ifndef Gnc_GpsReceiver_HPP
#define Gnc_GpsReceiver_HPP

#include "Gnc/GpsReceiverComponentAc.hpp"

namespace Gnc {

class GpsReceiver final : public GpsReceiverComponentBase {

public:
  // ----------------------------------------------------------------------
  // Component construction and destruction
  // ----------------------------------------------------------------------

  //! Construct GpsReceiver object
  GpsReceiver(const char *const compName //!< The component name
  );

  //! Destroy GpsReceiver object
  ~GpsReceiver();

private:
  // ----------------------------------------------------------------------
  // Handler implementations for typed input ports
  // ----------------------------------------------------------------------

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
  U32 m_ticks = 0;  //!< Cycles since boot
};

} // namespace Gnc

#endif
