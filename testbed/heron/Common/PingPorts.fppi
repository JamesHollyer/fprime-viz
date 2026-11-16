# Health ping ports for components that own a thread or a queue
@ Ping input from the health monitor
async input port pingIn: Svc.Ping
@ Ping reply to the health monitor
output port pingOut: Svc.Ping
