// ======================================================================
// \title  KestrelTopology.cpp
// \brief  Set-up and tear-down of the Kestrel topology
// ======================================================================
#include <Kestrel/Top/KestrelTopologyAc.hpp>

#include <cstring>

#include <Fw/Types/MallocAllocator.hpp>

using namespace Kestrel;

static Fw::MallocAllocator mallocator;

namespace Kestrel {
Fw::MemAllocator& memAllocator = mallocator;
}

// The base cycle is 10 Hz: GNC runs every cycle, the 1 Hz group every 10th and
// housekeeping every 100th.
static Svc::RateGroupDriver::DividerSet rateGroupDivisors{{{1, 0}, {10, 0}, {100, 0}}};

static Svc::ActiveRateGroup::ContextArray gncRateGroupContext(0);
static Svc::ActiveRateGroup::ContextArray rg1HzContext(0);
static Svc::ActiveRateGroup::ContextArray rgSlowContext(0);

static Svc::BufferManager::BufferBins frameBins;

enum TopologyConstants {
    RADIO_PRIORITY = 34,
    RADIO_STACK_SIZE = 64 * 1024,
    SEQUENCE_BUFFER_SIZE = 5 * 1024,
    FRAME_BUFFER_MANAGER_ID = 300,
    FRAME_BUFFER_SIZE = 2048,
    FRAME_BUFFER_COUNT = 8,
};

//! Configure the components that need project-specific input
static void configureTopology() {
    rateGroupDriver.configure(rateGroupDivisors);
    Gnc::gncRateGroup.configure(gncRateGroupContext);
    rg1Hz.configure(rg1HzContext);
    rgSlow.configure(rgSlowContext);

    cmdSeq.allocateBuffer(0, mallocator, SEQUENCE_BUFFER_SIZE);
    safingSeq.allocateBuffer(1, mallocator, SEQUENCE_BUFFER_SIZE);

    FileHandling::fileUplink.configure(".");
    FileHandling::fileDownlink.configure(".");
    FileHandling::prmDb.configureSandbox(".");

    // Raw image frames
    memset(&frameBins, 0, sizeof(frameBins));
    frameBins.bins[0].bufferSize = FRAME_BUFFER_SIZE;
    frameBins.bins[0].numBuffers = FRAME_BUFFER_COUNT;
    frameBufferManager.setup(FRAME_BUFFER_MANAGER_ID, 0, mallocator, frameBins);
}

namespace Kestrel {

void setupTopology(const TopologyState& state) {
    initComponents(state);
    setBaseIds();
    connectComponents();
    configComponents(state);
    const bool haveGround = (state.hostname != nullptr) && (state.port != 0);
    if (haveGround) {
        sband.configure(state.hostname, state.port);
    }
    configureTopology();
    regCommands();
    readParameters();
    loadParameters();
    startTasks(state);
    if (haveGround) {
        Os::TaskString name("SBandReceive");
        sband.start(name, RADIO_PRIORITY, RADIO_STACK_SIZE);
    }
}

void startRateGroups(const Fw::TimeInterval& interval) {
    linuxTimer.startTimer(interval);
}

void stopRateGroups() {
    linuxTimer.quit();
}

void teardownTopology(const TopologyState& state) {
    stopTasks(state);
    freeThreads(state);
    sband.stop();
    (void)sband.join();
    cmdSeq.deallocateBuffer(mallocator);
    safingSeq.deallocateBuffer(mallocator);
    frameBufferManager.cleanup();
    tearDownComponents(state);
    deinitComponents(state);
}

}  // namespace Kestrel
