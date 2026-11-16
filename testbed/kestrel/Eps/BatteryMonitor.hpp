// ======================================================================
// \title  BatteryMonitor.hpp
// \brief  hpp file for BatteryMonitor component implementation class
// ======================================================================

#ifndef Eps_BatteryMonitor_HPP
#define Eps_BatteryMonitor_HPP

#include "Eps/BatteryMonitorComponentAc.hpp"

namespace Eps {

class BatteryMonitor final : public BatteryMonitorComponentBase {

public:
  // ----------------------------------------------------------------------
  // Component construction and destruction
  // ----------------------------------------------------------------------

  //! Construct BatteryMonitor object
  BatteryMonitor(const char *const compName //!< The component name
  );

  //! Destroy BatteryMonitor object
  ~BatteryMonitor();

private:
  // ----------------------------------------------------------------------
  // Handler implementations for typed input ports
  // ----------------------------------------------------------------------

  //! Handler implementation for schedIn
  void schedIn_handler(FwIndexType portNum, //!< The port number
                       U32 context          //!< The call order
                       ) override;

private:
  F32 m_soc = 0.85f;   //!< State of charge, 0 to 1
  U32 m_ticks = 0;     //!< Seconds since boot
  bool m_low = false;  //!< Low voltage already reported
};

} // namespace Eps

#endif
