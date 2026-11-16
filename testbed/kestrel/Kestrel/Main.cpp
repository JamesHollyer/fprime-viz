// ======================================================================
// \title  Main.cpp
// \brief  Entry point for the Kestrel flight software running on a laptop
// ======================================================================
#include <getopt.h>
#include <signal.h>
#include <cstdlib>

#include <Fw/Logger/Logger.hpp>
#include <Kestrel/Top/KestrelTopology.hpp>
#include <Os/Os.hpp>

static void print_usage(const char* app) {
    Fw::Logger::log("Usage: ./%s [options]\n-a\tground station IPv4 address\n-p\tground station port\n", app);
}

//! Stop the base cycle on Ctrl-C so the program can shut down cleanly
static void signalHandler(int signum) {
    Kestrel::stopRateGroups();
}

int main(int argc, char* argv[]) {
    Os::init();
    U16 port_number = 0;
    I32 option = 0;
    char* hostname = nullptr;

    while ((option = getopt(argc, argv, "hp:a:")) != -1) {
        switch (option) {
            case 'a':
                hostname = optarg;
                break;
            case 'p':
                port_number = static_cast<U16>(atoi(optarg));
                break;
            case 'h':
            case '?':
            default:
                print_usage(argv[0]);
                return (option == 'h') ? 0 : 1;
        }
    }

    Kestrel::TopologyState inputs;
    inputs.hostname = hostname;
    inputs.port = port_number;

    signal(SIGINT, signalHandler);
    signal(SIGTERM, signalHandler);

    Fw::Logger::log("Hit Ctrl-C to quit\n");
    Kestrel::setupTopology(inputs);
    // 10 Hz base cycle; blocks until Ctrl-C
    Kestrel::startRateGroups(Fw::TimeInterval(0, 100000));
    Kestrel::teardownTopology(inputs);
    Fw::Logger::log("Exiting...\n");
    return 0;
}
