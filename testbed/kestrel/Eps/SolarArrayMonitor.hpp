// ======================================================================
// \title  SolarArrayMonitor.hpp
// \brief  hpp file for SolarArrayMonitor component implementation class
// ======================================================================

#ifndef Eps_SolarArrayMonitor_HPP
#define Eps_SolarArrayMonitor_HPP

#include "Eps/SolarArrayMonitorComponentAc.hpp"

namespace Eps {

class SolarArrayMonitor final : public SolarArrayMonitorComponentBase {

public:
  // ----------------------------------------------------------------------
  // Component construction and destruction
  // ----------------------------------------------------------------------

  //! Construct SolarArrayMonitor object
  SolarArrayMonitor(const char *const compName //!< The component name
  );

  //! Destroy SolarArrayMonitor object
  ~SolarArrayMonitor();

private:
  // ----------------------------------------------------------------------
  // Handler implementations for typed input ports
  // ----------------------------------------------------------------------

  //! Handler implementation for schedIn
  void schedIn_handler(FwIndexType portNum, //!< The port number
                       U32 context          //!< The call order
                       ) override;

private:
  U32 m_ticks = 0;  //!< Seconds since boot
};

} // namespace Eps

#endif
