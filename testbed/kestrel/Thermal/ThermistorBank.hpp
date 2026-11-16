// ======================================================================
// \title  ThermistorBank.hpp
// \brief  hpp file for ThermistorBank component implementation class
// ======================================================================

#ifndef Thermal_ThermistorBank_HPP
#define Thermal_ThermistorBank_HPP

#include "Thermal/ThermistorBankComponentAc.hpp"

namespace Thermal {

class ThermistorBank final : public ThermistorBankComponentBase {

public:
  // ----------------------------------------------------------------------
  // Component construction and destruction
  // ----------------------------------------------------------------------

  //! Construct ThermistorBank object
  ThermistorBank(const char *const compName //!< The component name
  );

  //! Destroy ThermistorBank object
  ~ThermistorBank();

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

} // namespace Thermal

#endif
