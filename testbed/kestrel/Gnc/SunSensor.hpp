// ======================================================================
// \title  SunSensor.hpp
// \brief  hpp file for SunSensor component implementation class
// ======================================================================

#ifndef Gnc_SunSensor_HPP
#define Gnc_SunSensor_HPP

#include "Gnc/SunSensorComponentAc.hpp"

namespace Gnc {

class SunSensor final : public SunSensorComponentBase {

public:
  // ----------------------------------------------------------------------
  // Component construction and destruction
  // ----------------------------------------------------------------------

  //! Construct SunSensor object
  SunSensor(const char *const compName //!< The component name
  );

  //! Destroy SunSensor object
  ~SunSensor();

private:
  // ----------------------------------------------------------------------
  // Handler implementations for typed input ports
  // ----------------------------------------------------------------------

  //! Handler implementation for schedIn
  void schedIn_handler(FwIndexType portNum, //!< The port number
                       U32 context          //!< The call order
                       ) override;

private:
  U32 m_ticks = 0;  //!< Samples taken
};

} // namespace Gnc

#endif
