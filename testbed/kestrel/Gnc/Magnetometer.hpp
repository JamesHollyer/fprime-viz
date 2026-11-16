// ======================================================================
// \title  Magnetometer.hpp
// \brief  hpp file for Magnetometer component implementation class
// ======================================================================

#ifndef Gnc_Magnetometer_HPP
#define Gnc_Magnetometer_HPP

#include "Gnc/MagnetometerComponentAc.hpp"

namespace Gnc {

class Magnetometer final : public MagnetometerComponentBase {

public:
  // ----------------------------------------------------------------------
  // Component construction and destruction
  // ----------------------------------------------------------------------

  //! Construct Magnetometer object
  Magnetometer(const char *const compName //!< The component name
  );

  //! Destroy Magnetometer object
  ~Magnetometer();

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
