// ======================================================================
// \title  PowerManager.hpp
// \brief  hpp file for PowerManager component implementation class
// ======================================================================

#ifndef Eps_PowerManager_HPP
#define Eps_PowerManager_HPP

#include "Eps/PowerManagerComponentAc.hpp"

namespace Eps {

class PowerManager final : public PowerManagerComponentBase {

public:
  // ----------------------------------------------------------------------
  // Component construction and destruction
  // ----------------------------------------------------------------------

  //! Construct PowerManager object
  PowerManager(const char *const compName //!< The component name
  );

  //! Destroy PowerManager object
  ~PowerManager();

private:
  // ----------------------------------------------------------------------
  // Handler implementations for typed input ports
  // ----------------------------------------------------------------------

  //! Handler implementation for arrayIn
  void arrayIn_handler(FwIndexType portNum, //!< The port number
                       F32 voltage, F32 currentA) override;

  //! Handler implementation for batteryIn
  void batteryIn_handler(FwIndexType portNum, //!< The port number
                         F32 voltage, F32 currentA, F32 stateOfCharge) override;

  //! Handler implementation for orbitIn
  //!
  //! Orbit state for eclipse prediction
  void orbitIn_handler(FwIndexType portNum, //!< The port number
                       F64 posX, F64 posY, F64 posZ, F64 velX, F64 velY,
                       F64 velZ, bool inEclipse) override;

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

  //! Handler implementation for switchRequestIn
  //!
  //! Load switch requests from other subsystems
  void switchRequestIn_handler(FwIndexType portNum, //!< The port number
                               const Eps::Channel &channel,
                               bool enabled) override;

private:
  F32 m_soc = 1.0f;        //!< Last battery state of charge
  F32 m_arrayW = 0.0f;     //!< Last array power
  F32 m_loadW = 14.0f;     //!< Estimated load: bus plus switched loads
  bool m_inEclipse = false;  //!< From the orbit propagator
  bool m_shed = false;     //!< Loads have been shed
  bool m_safeRequested = false;  //!< Safe mode already requested
};

} // namespace Eps

#endif
