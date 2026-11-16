// ======================================================================
// \title  Heater.hpp
// \brief  hpp file for Heater component implementation class
// ======================================================================

#ifndef Thermal_Heater_HPP
#define Thermal_Heater_HPP

#include "Thermal/HeaterComponentAc.hpp"

namespace Thermal {

class Heater final : public HeaterComponentBase {

public:
  // ----------------------------------------------------------------------
  // Component construction and destruction
  // ----------------------------------------------------------------------

  //! Construct Heater object
  Heater(const char *const compName //!< The component name
  );

  //! Destroy Heater object
  ~Heater();

private:
  // ----------------------------------------------------------------------
  // Handler implementations for typed input ports
  // ----------------------------------------------------------------------

  //! Handler implementation for heaterIn
  void heaterIn_handler(FwIndexType portNum, //!< The port number
                        bool enabled) override;

private:
  U32 m_on = 0;     //!< Seconds commanded on
  U32 m_total = 0;  //!< Seconds commanded in total
};

} // namespace Thermal

#endif
