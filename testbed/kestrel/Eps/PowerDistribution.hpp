// ======================================================================
// \title  PowerDistribution.hpp
// \brief  hpp file for PowerDistribution component implementation class
// ======================================================================

#ifndef Eps_PowerDistribution_HPP
#define Eps_PowerDistribution_HPP

#include "Eps/PowerDistributionComponentAc.hpp"

namespace Eps {

class PowerDistribution final : public PowerDistributionComponentBase {

public:
  // ----------------------------------------------------------------------
  // Component construction and destruction
  // ----------------------------------------------------------------------

  //! Construct PowerDistribution object
  PowerDistribution(const char *const compName //!< The component name
  );

  //! Destroy PowerDistribution object
  ~PowerDistribution();

private:
  // ----------------------------------------------------------------------
  // Handler implementations for typed input ports
  // ----------------------------------------------------------------------

  //! Handler implementation for switchIn
  //!
  //! Switch commands
  void switchIn_handler(FwIndexType portNum, //!< The port number
                        const Eps::Channel &channel, bool enabled) override;

private:
  // ----------------------------------------------------------------------
  // Handler implementations for commands
  // ----------------------------------------------------------------------

  //! Handler implementation for command SET_SWITCH
  //!
  //! Manually switch a channel
  void SET_SWITCH_cmdHandler(FwOpcodeType opCode, //!< The opcode
                             U32 cmdSeq, //!< The command sequence number
                             const Eps::Channel &channel,
                             bool enabled) override;

private:
  //! Switch one channel and report the new states
  void setSwitch(const Eps::Channel& channel, bool enabled);

  U8 m_states = 0;  //!< Switch states, one bit per channel
};

} // namespace Eps

#endif
