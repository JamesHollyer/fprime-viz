// ======================================================================
// \title  MomentumManager.hpp
// \brief  hpp file for MomentumManager component implementation class
// ======================================================================

#ifndef Gnc_MomentumManager_HPP
#define Gnc_MomentumManager_HPP

#include "Gnc/MomentumManagerComponentAc.hpp"

namespace Gnc {

class MomentumManager final : public MomentumManagerComponentBase {

public:
  // ----------------------------------------------------------------------
  // Component construction and destruction
  // ----------------------------------------------------------------------

  //! Construct MomentumManager object
  MomentumManager(const char *const compName //!< The component name
  );

  //! Destroy MomentumManager object
  ~MomentumManager();

private:
  // ----------------------------------------------------------------------
  // Handler implementations for typed input ports
  // ----------------------------------------------------------------------

  //! Handler implementation for fieldIn
  void fieldIn_handler(FwIndexType portNum, //!< The port number
                       F64 x, F64 y, F64 z) override;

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

  //! Handler implementation for speedIn
  void speedIn_handler(FwIndexType portNum, //!< The port number
                       F32 rpm) override;

private:
  F32 m_speed[4] = {0.0f, 0.0f, 0.0f, 0.0f};  //!< Last wheel speeds
  U32 m_ticks = 0;                            //!< Cycles since boot
};

} // namespace Gnc

#endif
