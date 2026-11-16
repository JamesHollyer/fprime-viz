// ======================================================================
// \title  ThermalController.hpp
// \brief  hpp file for ThermalController component implementation class
// ======================================================================

#ifndef Thermal_ThermalController_HPP
#define Thermal_ThermalController_HPP

#include "Thermal/ThermalControllerComponentAc.hpp"

namespace Thermal {

class ThermalController final : public ThermalControllerComponentBase {

public:
  // ----------------------------------------------------------------------
  // Component construction and destruction
  // ----------------------------------------------------------------------

  //! Construct ThermalController object
  ThermalController(const char *const compName //!< The component name
  );

  //! Destroy ThermalController object
  ~ThermalController();

private:
  // ----------------------------------------------------------------------
  // Handler implementations for typed input ports
  // ----------------------------------------------------------------------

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
  //!
  //! Power budget, heaters are inhibited when margin is low
  void powerStateIn_handler(FwIndexType portNum, //!< The port number
                            F32 stateOfCharge, F32 marginW,
                            bool inEclipse) override;

  //! Handler implementation for schedIn
  void schedIn_handler(FwIndexType portNum, //!< The port number
                       U32 context          //!< The call order
                       ) override;

  //! Handler implementation for temperatureIn
  void temperatureIn_handler(FwIndexType portNum, //!< The port number
                             const Thermal::Zone &zone, F32 degC) override;

private:
  // ----------------------------------------------------------------------
  // Handler implementations for commands
  // ----------------------------------------------------------------------

  //! Handler implementation for command SET_HEATER
  //!
  //! Override a heater
  void SET_HEATER_cmdHandler(FwOpcodeType opCode, //!< The opcode
                             U32 cmdSeq, //!< The command sequence number
                             const Thermal::Zone &zone, bool enabled) override;

private:
  F32 m_degC[4] = {20.0f, 20.0f, 20.0f, 20.0f};  //!< Last temperature per zone
  bool m_heater[4] = {false, false, false, false};  //!< Heater state per zone
  bool m_override[4] = {false, false, false, false};  //!< Zone is under manual control
  bool m_hot[4] = {false, false, false, false};  //!< Over temperature already reported
  bool m_railOn = false;   //!< Heater rail requested from the EPS
  bool m_inhibit = false;  //!< Heaters inhibited: power margin is low
};

} // namespace Thermal

#endif
