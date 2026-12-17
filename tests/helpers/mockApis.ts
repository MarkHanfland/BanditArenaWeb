const demoOperator = {
  operatorId: 'operator-demo-001',
  customerId: 'customer-demo-001',
  name: 'Bandit Demo Operator',
  status: 'active',
  sessionLimitPerDay: 8,
  schedulingPolicy: 'commercial',
  timezone: 'America/Chicago',
};

const demoVenue = {
  venueId: 'venue-demo-001',
  name: 'Bandit Arena Lab',
  status: 'active',
  timezone: 'America/Chicago',
  ownerCustomerId: 'customer-demo-001',
  ownerOrgId: 'customer-demo-001',
  policyProfile: 'booking',
  siteKind: 'commercial',
  latitude: 41.8781,
  longitude: -87.6298,
  lat: 41.8781,
  lng: -87.6298,
  formattedAddress: 'Chicago, IL',
};

const demoCustomer = {
  customerId: 'customer-demo-001',
  name: 'Bandit Lab Facilities',
  status: 'active',
  billingEmail: 'facilities@banditlab.example',
};

// Each test gets its own copy: the mock edits these records when a page saves.
export function createCloudFixture() {
  const users = [
    {
      userId: 'user-demo-001',
      name: 'Alex Runner',
      email: 'alex.runner@example.com',
      enrollmentState: 'active',
      ageAttested: true,
      safetyProfile: { heightCm: 178, weightKg: 72, strideCm: 75 },
      dateOfBirth: '1990-01-01',
    },
    {
      userId: 'user-demo-002',
      name: 'Jordan Pending',
      email: 'jordan.pending@example.com',
      enrollmentState: 'pending',
      ageAttested: true,
      safetyProfile: { heightCm: 170, weightKg: 68, strideCm: 70 },
      dateOfBirth: '1992-06-01',
    },
  ];

  const transitions: Record<string, string[]> = {
    pending: ['active', 'revoked'],
    active: ['suspended', 'revoked'],
    suspended: ['active', 'revoked'],
    revoked: [],
  };

  const assignments: Array<{ assignmentId: string; venueId: string; role: string; principal: string }> = [];
  const licenses: Array<Record<string, unknown>> = [
    {
      licenseId: 'lic-demo-001',
      planId: 'venue_pro',
      licenseTier: 'venue_pro',
      status: 'active',
      assignedDeviceId: null,
      expiresAt: null,
    },
  ];
  const reservations = [
    {
      slotId: 'slot-now',
      startTime: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
      endTime: new Date(Date.now() + 25 * 60 * 1000).toISOString(),
      status: 'booked',
      userId: 'user-demo-001',
      resourceId: 'i1',
    },
    // Relative to now so the fixture never expires (PM review: no hard-coded dates).
    { slotId: 'slot-001', startTime: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), status: 'available' },
  ];
  const media = [
    {
      mediaId: 'm1',
      name: 'Alpine Trail',
      description: 'Demo',
      cover: 'https://placehold.co/200x120',
      image: 'https://placehold.co/200x120',
      pricePerMinute: 0.1,
      version: 1,
    },
  ];
  const instances = [
    {
      instanceId: 'i1',
      computeSerialNumber: 'BA-SN-001',
      displayName: 'Lab Bay 1',
      venueId: 'venue-demo-001',
      status: 'online',
      firmwareVersion: '1.0',
      updateAvailable: false,
    },
    {
      instanceId: 'i-provisioned',
      computeSerialNumber: 'BA-SN-PROV',
      displayName: 'Staging Bay',
      venueId: 'venue-demo-001',
      status: 'provisioned',
      firmwareVersion: '1.0',
    },
  ];
  const maintenance: Record<string, Array<Record<string, unknown>>> = {
    i1: [],
  };
  const tickets: Array<Record<string, unknown>> = [
    {
      ticketId: 'ticket-demo-001',
      subject: 'Belt drift on Bay 1',
      status: 'open',
      instanceId: 'i1',
      createdAt: new Date().toISOString(),
      priority: 'normal',
    },
  ];
  const diagCommands: Array<Record<string, unknown>> = [];
  const orders: Array<Record<string, unknown>> = [];
  const quotes: Array<Record<string, unknown>> = [];
  const offerings: Array<Record<string, unknown>> = [
    {
      skuId: 'BA-CORE-BUNDLE',
      offeringType: 'primary_system',
      name: 'Bandit Arena Core',
      stream: 'hardware',
      unitPriceUsd: 25000,
      productId: 'bandit-arena-core',
    },
    {
      skuId: 'BA-PRO-BUNDLE',
      offeringType: 'primary_system',
      name: 'Bandit Arena Pro',
      stream: 'hardware',
      unitPriceUsd: 32000,
      productId: 'bandit-arena-pro',
    },
    {
      skuId: 'BA-SPARE-MEMBRANE',
      offeringType: 'spare',
      name: 'Replacement tread membrane',
      stream: 'parts',
      unitPriceUsd: 1600,
      componentId: 'hw-membrane',
      compatibleProductIds: ['bandit-arena-core', 'bandit-arena-pro'],
    },
    {
      skuId: 'BA-ADDON-DOME',
      offeringType: 'addon',
      name: 'Projection dome add-on',
      stream: 'hardware',
      unitPriceUsd: 8500,
      compatibleProductIds: ['bandit-arena-pro'],
      requiresFeatures: ['dome_capable'],
    },
  ];
  const alerts: Array<Record<string, unknown>> = [
    {
      alertId: 'alert-001',
      ruleId: 'rule-device-offline',
      instanceId: 'i1',
      metric: 'device_status',
      severity: 'warning',
      status: 'open',
      message: 'Device i1 is offline',
    },
  ];
  const notifications: Array<Record<string, unknown>> = [];
  const sessions = [
    {
      sessionId: 'session-demo-001',
      userId: 'user-demo-001',
      mediaId: 'm1',
      instanceId: 'i1',
      venueId: 'venue-demo-001',
      venueName: 'Bandit Arena Lab',
      instanceDisplayName: 'Lab Bay 1',
      status: 'completed',
      startTime: '2026-08-20T15:00:00.000Z',
      endTime: '2026-08-20T15:10:00.000Z',
      duration: 600,
    },
    {
      sessionId: 'session-demo-002',
      userId: 'user-demo-001',
      mediaId: 'm1',
      instanceId: 'i1',
      venueId: 'venue-demo-001',
      venueName: 'Bandit Arena Lab',
      instanceDisplayName: 'Lab Bay 1',
      status: 'active',
      startTime: '2026-08-26T14:00:00.000Z',
      duration: 120,
    },
  ];

  return {
    operator: { ...demoOperator },
    operators: [{ ...demoOperator }] as Array<Record<string, any>>,
    customers: [{ ...demoCustomer }] as Array<Record<string, any>>,
    venues: [{ ...demoVenue }] as Array<Record<string, any>>,
    users,
    transitions,
    assignments,
    roleBindings: [] as Array<{ bindingId: string; principal: string; role: string; scopeType: string; scopeId: string }>,
    staffInvitations: [] as Array<Record<string, unknown>>,
    suspendedStaff: [] as string[],
    rolesElsewhere: [] as string[],
    removedStaff: [] as Array<{ principal: string; emergency: boolean }>,
    acceptedInvites: [] as string[],
    reviewCompletion: [] as Array<Record<string, any>>,
    // The operator accounts role-bindings/me names. Unset means the caller's own, with its venues.
    myAccounts: null as null | Array<Record<string, any>>,
    accessReviews: [] as Array<Record<string, any>>,
    licenses,
    reservations,
    media,
    lastMediaPatch: null as { mediaId: string; body: Record<string, unknown> } | null,
    instances,
    maintenance,
    tickets,
    diagCommands,
    machineCommands: [] as Array<Record<string, unknown>>,
    orders,
    quotes,
    cycles: [] as Array<Record<string, unknown>>,
    offerings,
    alerts,
    notifications,
    incidents: [] as Array<Record<string, unknown>>,
    sessions,
    opsLogs: [] as Array<Record<string, unknown>>,
    opsIncidents: [] as Array<Record<string, unknown>>,
    venueSimulatorRuns: [] as Array<Record<string, unknown>>,
    venueSimulatorScenarios: undefined as Array<Record<string, unknown>> | undefined,
    denyFleetAnalytics: true,
    onboardingComplete: false,
    // A test reshapes the venue's day grid; it gets the default grid and returns the one to serve.
    availability: null as null | ((grid: Record<string, any>) => Record<string, any>),
  };
}

export type CloudFixture = ReturnType<typeof createCloudFixture>;

export async function mockCloudApi(page, fixture: CloudFixture = createCloudFixture()) {
  // SW-089: browser PutObject to presigned S3 URL (not under /api).
  await page.route('https://s3.mock.local/**', async (route) => {
    if (route.request().method() === 'PUT') {
      return route.fulfill({ status: 200, body: '' });
    }
    return route.fallback();
  });

  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace(/^\/api/, '') || '/';
    const method = route.request().method();

    const json = (body: object, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

    // The cloud works in the operator account the request names, or in the caller's own. A venue without an
    // operatorId is in the caller's own account.
    const home = fixture.operator?.operatorId;
    const account = route.request().headers()['x-bandit-tenant'] || home;
    const accountOf = (venue: Record<string, any>) => venue.operatorId || home;
    const venuesIn = (operatorId: string) => (fixture.venues || []).filter((venue) => accountOf(venue) === operatorId);
    // An account with its customer, and its venues with the customer that owns each, as the cloud returns them.
    const customerOf = (id: string) => (fixture.customers || [demoCustomer]).find((c) => c.customerId === id);
    const describe = (entry: Record<string, any>, venues = venuesIn(entry.operatorId)) => {
      const owners = [...new Set(venuesIn(entry.operatorId).map((venue) => venue.ownerCustomerId).filter(Boolean))];
      const customerId = entry.customerId || (owners.length === 1 ? owners[0] : null);
      return {
        ...entry,
        customerId,
        customerName: customerOf(customerId)?.name || '',
        customerStatus: customerOf(customerId)?.status || null,
        venueCount: venues.length,
        venues: venues.map((venue) => ({ ...venue, ownerName: customerOf(venue.ownerCustomerId)?.name || '' })),
      };
    };

    if (path === '/operators/me') {
      return json({ operator: (fixture.operators || []).find((entry) => entry.operatorId === account) || fixture.operator, message: 'Current operator account' });
    }
    if (path === '/onboarding/checklist' && method === 'GET') {
      const waiting = {
        id: 'agreement_signed',
        label: 'Agreement signed',
        owner: 'customer',
        status: 'waiting',
        completedAt: null,
        overdue: false,
      };
      const steps = fixture.onboardingComplete
        ? [
            { ...waiting, status: 'complete', completedAt: new Date().toISOString() },
            { id: 'first_session', label: 'First session completed', owner: 'customer', status: 'complete', completedAt: new Date().toISOString(), overdue: false },
          ]
        : [
            waiting,
            { id: 'deposit_paid', label: 'Deposit paid', owner: 'customer', status: 'waiting', completedAt: null, overdue: false },
            { id: 'device_commissioned', label: 'Device commissioned', owner: 'bandit', status: 'waiting', expectedDate: new Date(Date.now() + 14 * 86400000).toISOString(), overdue: false },
            { id: 'staff_invited', label: 'Staff invited', owner: 'customer', status: 'waiting', overdue: false },
            { id: 'first_session', label: 'First session completed', owner: 'customer', status: 'waiting', overdue: false },
          ];
      return json({
        complete: Boolean(fixture.onboardingComplete),
        checklists: [{
          agreementId: fixture.onboardingComplete ? 'agr-demo-001' : null,
          siteKind: 'commercial',
          complete: Boolean(fixture.onboardingComplete),
          steps,
        }],
        message: 'Onboarding checklist',
      });
    }
    if (path === '/operators' && method === 'GET') {
      return json({
        operators: (fixture.operators || [demoOperator]).map((entry) => describe(entry)),
        message: 'Operator accounts',
      });
    }
    if (path === '/operators' && method === 'POST') {
      const body = route.request().postDataJSON() || {};
      const operator = {
        operatorId: body.operatorId || `tenant-${Date.now()}`,
        name: body.name || 'New account',
        status: 'active',
        customerId: body.customerId || null,
        timezone: body.timezone || null,
      };
      fixture.operators = [...(fixture.operators || [{ ...demoOperator }]), operator];
      return json({ operator, message: 'Operator account created' }, 201);
    }
    const ownAccounts = (id: string) => (fixture.operators || []).map((entry) => describe(entry)).filter((entry) => entry.customerId === id);
    const staysOpenFor = (id: string) => ownAccounts(id).flatMap((entry) => venuesIn(entry.operatorId))
      .filter((venue) => venue.ownerCustomerId !== id && venue.status !== 'deactivated').map(({ venueId, name }) => ({ venueId, name }));
    // The customer's venues, and its account unless that still runs a venue of someone else.
    const setCustomerStatus = (id: string, status: string) => {
      const accounts = ownAccounts(id).map((entry) => entry.operatorId);
      const shared = staysOpenFor(id).length > 0;
      for (const venue of fixture.venues || []) {
        if (venue.ownerCustomerId !== id) continue;
        if (status === 'deactivated' && venue.status !== 'deactivated') Object.assign(venue, { status, closedWithCustomer: true });
        else if (status === 'active' && venue.closedWithCustomer) Object.assign(venue, { status, closedWithCustomer: false });
      }
      for (const entry of fixture.operators || []) {
        if (accounts.includes(entry.operatorId) && (status === 'active' || !shared)) entry.status = status;
      }
    };
    const impactOf = path.match(/^\/(operators|customers|venues)\/([^/]+)\/deactivation-impact$/);
    if (impactOf && method === 'GET') {
      const [, kind, id] = impactOf;
      if (kind !== 'customers') return json({ impact: { activeVenues: venuesIn(id).length, machines: 2, upcomingBookings: 3, staff: 4 } });
      const venues = (fixture.venues || []).filter((venue) => venue.ownerCustomerId === id && venue.status !== 'deactivated')
        .map((venue) => ({
          venueId: venue.venueId, name: venue.name, operatorId: accountOf(venue),
          operatorName: (fixture.operators || []).find((entry) => entry.operatorId === accountOf(venue))?.name,
        }));
      return json({ impact: { activeVenues: venues.length, machines: 2, upcomingBookings: 3, staff: 4, venues, staysOpenFor: staysOpenFor(id) } });
    }
    const operatorItem = path.match(/^\/operators\/([^/]+)$/);
    if (operatorItem && operatorItem[1] !== 'me' && method === 'PATCH') {
      const body = route.request().postDataJSON() || {};
      const operators = fixture.operators || [{ ...demoOperator }];
      const operator = operators.find((entry) => entry.operatorId === operatorItem[1]);
      if (!operator) return json({ error: 'Operator not found' }, 404);
      Object.assign(operator, body);
      fixture.operators = operators;
      return json({ operator, message: 'Operator updated' });
    }
    if (operatorItem && operatorItem[1] !== 'me' && method === 'DELETE') {
      const operators = fixture.operators || [{ ...demoOperator }];
      const operator = operators.find((entry) => entry.operatorId === operatorItem[1]);
      if (!operator) return json({ error: 'Operator not found' }, 404);
      operator.status = 'deactivated';
      fixture.operators = operators;
      return json({ operator, message: 'Operator deactivated' });
    }
    if (path === '/customers' && method === 'GET') {
      return json({
        customers: fixture.customers || [demoCustomer],
        message: 'Customer list',
      });
    }
    if (path === '/customers' && method === 'POST') {
      const body = route.request().postDataJSON() || {};
      const customer = {
        customerId: body.customerId || `customer-${Date.now()}`,
        name: body.name || 'New Customer',
        status: 'active',
      };
      fixture.customers = [...(fixture.customers || [{ ...demoCustomer }]), customer];
      return json({ customer, message: 'Customer created' }, 201);
    }
    const customerItem = path.match(/^\/customers\/([^/]+)$/);
    if (customerItem && method === 'PATCH') {
      const body = route.request().postDataJSON() || {};
      const customers = fixture.customers || [{ ...demoCustomer }];
      const customer = customers.find((entry) => entry.customerId === customerItem[1]);
      if (!customer) return json({ error: 'Customer not found' }, 404);
      Object.assign(customer, body);
      fixture.customers = customers;
      if (body.status) setCustomerStatus(customer.customerId, body.status);
      return json({ customer, message: 'Customer updated' });
    }
    if (customerItem && method === 'DELETE') {
      const customers = fixture.customers || [{ ...demoCustomer }];
      const customer = customers.find((entry) => entry.customerId === customerItem[1]);
      if (!customer) return json({ error: 'Customer not found' }, 404);
      customer.status = 'deactivated';
      fixture.customers = customers;
      setCustomerStatus(customer.customerId, 'deactivated');
      return json({ customer, message: 'Customer deactivated' });
    }
    if (path === '/venues' && method === 'GET') {
      const customers = fixture.customers || [demoCustomer]
      return json({
        venues: venuesIn(account).map((venue) => {
          const ownerCustomerId = venue.ownerCustomerId || venue.ownerOrgId || null
          const owner = customers.find((c) => c.customerId === ownerCustomerId)
          return { ...venue, ownerCustomerId, ownerName: owner?.name || null }
        }),
        message: 'List of venues',
      });
    }
    if (path === '/venues' && method === 'POST') {
      const body = route.request().postDataJSON() || {};
      const ownerCustomerId = body.ownerCustomerId || null
      const owner = (fixture.customers || []).find((c) => c.customerId === ownerCustomerId)
      const venue = {
        venueId: body.venueId || `venue-${Date.now()}`,
        name: body.name || 'New Venue',
        operatorId: account,
        policyProfile: body.policyProfile || 'booking',
        timezone: body.timezone,
        formattedAddress: body.formattedAddress,
        status: 'active',
        ownerCustomerId,
        ownerName: owner?.name || null,
      };
      fixture.venues = [...(fixture.venues || [{ ...demoVenue }]), venue];
      return json({ venue, message: 'Venue created' }, 201);
    }
    const venueItem = path.match(/^\/venues\/([^/]+)$/);
    if (venueItem && method === 'GET') {
      const venues = fixture.venues || [{ ...demoVenue }];
      const venue = venues.find((entry) => entry.venueId === decodeURIComponent(venueItem[1]));
      if (!venue) return json({ error: 'Venue not found' }, 404);
      const machines = (fixture.instances || [])
        .filter((device) => device.venueId === venue.venueId && device.status !== 'decommissioned')
        .map((device) => ({
          instanceId: device.instanceId,
          displayName: device.displayName || device.instanceId,
          venueId: device.venueId,
          status: device.status || 'active',
          healthState: device.healthState || 'unknown',
          lastSeen: device.lastSeen || null,
          linkUp: device.linkUp === true,
          treadmillState: device.treadmillState || null,
          safetyLatched: device.safetyLatched === true,
          sessionActive: device.sessionActive === true,
          paused: device.paused === true,
          playerSession: device.playerSession || null,
          dispatchGate: device.dispatchGate || null,
          lastTurnoverSeconds: device.lastTurnoverSeconds ?? null,
        }));
      return json({ message: 'Venue details', venue: { ...venue, machines } });
    }
    const machineCommand = path.match(/^\/venues\/([^/]+)\/devices\/([^/]+)\/commands$/);
    if (machineCommand && method === 'POST') {
      const body = route.request().postDataJSON() || {};
      const command = {
        commandId: `cmd-mock-${fixture.machineCommands.length + 1}`,
        instanceId: decodeURIComponent(machineCommand[2]),
        type: body.type || 'safety-stop',
        serviceName: body.serviceName || null,
        status: 'queued',
        requestedAt: new Date().toISOString(),
      } as Record<string, unknown>;
      fixture.machineCommands.push(command);
      return json({ message: 'Command queued', command }, 202);
    }
    const readCommand = path.match(/^\/venues\/([^/]+)\/devices\/([^/]+)\/commands\/([^/]+)$/);
    if (readCommand && method === 'GET') {
      const command = fixture.machineCommands.find((entry) => entry.commandId === decodeURIComponent(readCommand[3]));
      if (!command) return json({ error: 'Command not found' }, 404);
      // A test sets the machine's answer. Without one the machine has not answered yet.
      return json({ message: 'Command', command: { ...command, ...(fixture.commandAnswer || {}) } });
    }
    const machineLive = path.match(/^\/venues\/([^/]+)\/devices\/([^/]+)\/live$/);
    if (machineLive && method === 'GET') {
      const device = (fixture.instances || []).find((entry) => entry.instanceId === decodeURIComponent(machineLive[2]));
      if (!device) return json({ error: 'Machine not found' }, 404);
      return json({
        machine: {
          instanceId: device.instanceId,
          displayName: device.displayName || device.instanceId,
          linkUp: device.linkUp === true,
          treadmillState: device.treadmillState || null,
          safetyLatched: device.safetyLatched === true,
          sessionActive: device.sessionActive === true,
          paused: device.paused === true,
          services: device.services || [],
        },
        transitions: device.transitions || [],
        commands: fixture.machineCommands.filter((command) => command.instanceId === device.instanceId).slice().reverse(),
        snapshotIntervalSeconds: 1,
      });
    }
    if (venueItem && method === 'PATCH') {
      const body = route.request().postDataJSON() || {};
      const venues = fixture.venues || [{ ...demoVenue }];
      const venue = venues.find((entry) => entry.venueId === venueItem[1]);
      if (!venue) return json({ error: 'Venue not found' }, 404);
      if (body.preview) return json({ preview: { activeSessions: 0, bookingCount: 0, bookings: [] }, message: 'Nothing is changed' });
      Object.assign(venue, body);
      fixture.venues = venues;
      return json({ venue, message: 'Venue updated' });
    }
    if (venueItem && method === 'DELETE') {
      const venues = fixture.venues || [{ ...demoVenue }];
      const venue = venues.find((entry) => entry.venueId === venueItem[1]);
      if (!venue) return json({ error: 'Venue not found' }, 404);
      venue.status = 'deactivated';
      fixture.venues = venues;
      return json({ venue, message: 'Venue deactivated' });
    }
    if (path.match(/^\/venues\/[^/]+\/dispatch-queue\/stop-all$/) && method === 'POST') {
      fixture.stopAllCalls = (fixture.stopAllCalls || 0) + 1;
      const queued = (fixture.instances || [])
        .filter((device) => device.linkUp && !device.safetyLatched && (device.treadmillState === 'OPERATING' || device.sessionActive))
        .map((device) => {
          const command = { commandId: `cmd-mock-${fixture.machineCommands.length + 1}`, instanceId: device.instanceId, type: 'safety-stop', status: 'queued' };
          fixture.machineCommands.push(command);
          return { instanceId: device.instanceId, displayName: device.displayName || device.instanceId, commandId: command.commandId };
        });
      const refused = fixture.stopAllRefused || [];
      const missed = refused.map((item: { displayName: string }) => item.displayName).join(', ');
      const message = [
        queued.length ? `Safety stop sent to ${queued.length} machine${queued.length === 1 ? '' : 's'}.` : '',
        missed ? `The stop did not reach ${missed}. Stop it at the machine.` : '',
      ].filter(Boolean).join(' ') || 'No machine is running.';
      return json({ message, stopped: queued.map((item) => item.instanceId), commands: queued, refused });
    }
    const partyDispatch = path.match(/^\/venues\/([^/]+)\/dispatch-queue\/entries\/([^/]+)\/dispatch$/);
    if (partyDispatch && method === 'POST') {
      fixture.partyDispatches = [...(fixture.partyDispatches || []), partyDispatch[2]];
      if (fixture.partyDispatchError) return json({ error: fixture.partyDispatchError, code: 'NOT_BOARDING' }, 409);
      return json({ message: 'Dispatched 2 machines.', queue: fixture.dispatchQueues[partyDispatch[1]] });
    }
    if (path.match(/^\/venues\/[^/]+\/training-board$/) && method === 'GET') {
      if (fixture.trainingBoardDown) return json({ error: 'The service is not available' }, 503);
      return json({ message: 'Training board', board: fixture.trainingBoard || { cohorts: [], media: [], trainees: [] } });
    }
    const dispatchQueue = path.match(/^\/venues\/([^/]+)\/dispatch-queue$/);
    if (dispatchQueue && method === 'GET') {
      const venueId = decodeURIComponent(dispatchQueue[1]);
      fixture.dispatchQueues = fixture.dispatchQueues || {};
      const queue = fixture.dispatchQueues[venueId] || {
        venueId,
        policyProfile: 'theme_park',
        paused: false,
        headcount: 0,
        estimatedWaitMinutes: 0,
        readyMachines: 2,
        avgTurnoverSeconds: 48,
        targetCycleSeconds: 240,
        targetTurnoverSeconds: 60,
        machines: [
          { instanceId: 'instance-tp-01', displayName: 'TP-01 Cyclone', dispatchState: 'ready', gate: { sensedOk: true, heightCheck: 'OK', boundaryCheck: 'OK', safetyLatch: 'Secure' } },
          { instanceId: 'instance-tp-02', displayName: 'TP-02 Cyclone', dispatchState: 'ready', gate: { sensedOk: true, heightCheck: 'OK', boundaryCheck: 'OK', safetyLatch: 'Secure' } },
        ],
        waitlist: [],
      };
      fixture.dispatchQueues[venueId] = queue;
      return json({ message: 'Dispatch queue', queue });
    }
    if (path.match(/^\/venues\/[^/]+\/dispatch-queue\/entries$/) && method === 'POST') {
      const venueId = decodeURIComponent(path.split('/')[2]);
      const body = route.request().postDataJSON() || {};
      fixture.dispatchQueues = fixture.dispatchQueues || {};
      const queue = fixture.dispatchQueues[venueId] || { venueId, waitlist: [], machines: [], headcount: 0, paused: false, readyMachines: 1 };
      const entry = {
        entryId: `dq-${(queue.waitlist?.length || 0) + 1}`,
        position: (queue.waitlist?.length || 0) + 1,
        partySize: body.partySize || 1,
        riderNumbers: body.source === 'kiosk' ? [1] : [],
        estimatedWaitMinutes: 2,
        createdAt: new Date().toISOString(),
      };
      queue.waitlist = [...(queue.waitlist || []), entry];
      queue.headcount = (queue.headcount || 0) + entry.partySize;
      fixture.dispatchQueues[venueId] = queue;
      return json({ message: 'Queued', queue, entry }, 201);
    }
    if (path.match(/^\/venues\/[^/]+\/dispatch-queue\/(pause|call-next)$/) && method === 'POST') {
      const parts = path.split('/');
      const venueId = decodeURIComponent(parts[2]);
      const action = parts[4];
      fixture.dispatchQueues = fixture.dispatchQueues || {};
      const queue = fixture.dispatchQueues[venueId] || { venueId, waitlist: [], machines: [], paused: false, readyMachines: 1 };
      if (action === 'pause') {
        const body = route.request().postDataJSON() || {};
        queue.paused = body.paused !== undefined ? Boolean(body.paused) : !queue.paused;
      }
      if (action === 'call-next' && queue.waitlist?.length) {
        queue.waitlist = queue.waitlist.slice(1);
        queue.headcount = Math.max(0, (queue.headcount || 1) - 1);
        if (queue.machines?.[0]) queue.machines[0].dispatchState = 'loading';
      }
      fixture.dispatchQueues[venueId] = queue;
      return json({ message: 'Updated', queue });
    }
    if (path.match(/^\/venues\/[^/]+\/machines\/[^/]+\/dispatch/) && method === 'POST') {
      return json({
        message: 'Cycle dispatched',
        machine: { instanceId: 'instance-tp-01', dispatchState: 'in_cycle', gate: { sensedOk: true } },
        session: { sessionId: 'session-cycle-1', policyProfile: 'theme_park', userId: null },
      });
    }
    const trainingBoard = path.match(/^\/venues\/([^/]+)\/training-board$/);
    if (trainingBoard && method === 'GET') {
      const venueId = decodeURIComponent(trainingBoard[1]);
      return json({
        message: 'Training board',
        board: {
          venueId,
          policyProfile: 'training',
          cohorts: [
            {
              id: 'coh-1:blk-1',
              cohortId: 'coh-1',
              blockId: 'blk-1',
              name: 'Alpha Squad',
              windowLabel: '14:00 - 16:00',
              label: 'Alpha Squad (14:00 - 16:00)',
            },
          ],
          media: [
            {
              mediaId: 'media-demo-001',
              title: 'Urban Breach Sim v2.4',
              stagedAcrossFleet: true,
              label: 'Urban Breach Sim v2.4 (Staged across fleet)',
            },
          ],
          stats: { totalTrainees: 2, checkedIn: 1, eligibleReady: 1, readyToStart: 1, actionNeeded: 1 },
          trainees: [
            {
              cohortId: 'coh-1',
              blockId: 'blk-1',
              optionId: 'coh-1:blk-1',
              cohortName: 'Alpha Squad',
              userId: 'user-trainee-001',
              displayName: 'Sgt. M. Vance',
              rank: 'Sgt.',
              resourceId: 'instance-tr-01',
              machineName: 'TR-01 Alpha',
              scenario: 'Urban Breach Sim v2.4',
              mediaId: 'media-demo-001',
              eligibility: 'eligible',
              action: 'start_run',
              checkedIn: true,
              sessionStatus: 'ready',
              gateOk: true,
              reservationId: 'slot-train-1',
            },
            {
              cohortId: 'coh-1',
              blockId: 'blk-1',
              optionId: 'coh-1:blk-1',
              cohortName: 'Alpha Squad',
              userId: 'user-trainee-002',
              displayName: 'Cpl. R. Chen',
              rank: 'Cpl.',
              resourceId: 'instance-tr-02',
              machineName: 'TR-02 Bravo',
              scenario: 'Urban Breach Sim v2.4',
              mediaId: 'media-demo-001',
              eligibility: 'action_needed',
              eligibilityReason: 'Waiver Expired',
              action: 'resolve',
              checkedIn: false,
              sessionStatus: 'blocked',
            },
          ],
        },
      });
    }
    if (path === '/cohorts' && method === 'GET') {
      return json({
        message: 'Cohorts',
        cohorts: [{ cohortId: 'coh-1', name: 'Alpha Squad', venueId: 'venue-train-001', status: 'active' }],
      });
    }
    if (path === '/cohorts' && method === 'POST') {
      const body = route.request().postDataJSON() || {};
      return json({
        message: 'Cohort created',
        cohort: {
          cohortId: 'coh-new-1',
          name: body.name || 'New Cohort',
          venueId: body.venueId,
          status: 'active',
          traineeUserIds: [],
        },
      }, 201);
    }
    if (path === '/venue-simulator/scenarios' && method === 'GET') {
      return json({
        message: 'Venue simulator scenarios',
        scenarios: fixture.venueSimulatorScenarios || [
          {
            scenarioId: 'booking.happy-path',
            profile: 'booking',
            defaultVenueId: 'venue-demo-001',
            label: 'Booking happy path',
            description: 'Enrollment-ready player through session close.',
            anchors: ['A6', 'B1', 'C4', 'D10', 'D12', 'F3'],
            requirementIds: ['FR-SW-CFG-011'],
            defaultMachineCount: 3,
            optionsSchema: { skipEnrollment: { type: 'boolean', default: false } },
          },
          {
            scenarioId: 'theme_park.queue-dispatch',
            profile: 'theme_park',
            defaultVenueId: 'test-venue-theme-park',
            label: 'Theme park queue + dispatch',
            description: 'Enqueue, Call Next, Dispatch.',
            anchors: ['CP1', 'CP3', 'DP1'],
            requirementIds: ['FR-SW-CFG-011', 'FR-SW-SVC-045'],
            defaultMachineCount: 4,
            optionsSchema: { enqueueCount: { type: 'integer', default: 3 } },
          },
        ],
      });
    }
    if (path === '/venue-simulator/runs' && method === 'GET') {
      return json({
        message: 'Venue simulator runs',
        runs: fixture.venueSimulatorRuns || [],
      });
    }
    if (path === '/venue-simulator/runs' && method === 'POST') {
      const body = route.request().postDataJSON() || {};
      const run = {
        runId: `sim-mock-${(fixture.venueSimulatorRuns || []).length + 1}`,
        scenarioId: body.scenarioId,
        venueId: body.venueId,
        status: 'passed',
        outcome: 'pass',
        machineCount: body.machineCount || 3,
        options: body.options || {},
        steps: [
          { stepId: 'CFG', requirementId: 'FR-SW-CFG-010', status: 'pass', detail: `Venue ${body.venueId}` },
          { stepId: 'RUN', requirementId: 'FR-SW-CFG-011', status: 'pass', detail: 'Mock run completed' },
        ],
        generated: {},
        devices: [],
        createdAt: new Date().toISOString(),
        finishedAt: new Date().toISOString(),
      };
      fixture.venueSimulatorRuns = [run, ...(fixture.venueSimulatorRuns || [])];
      return json({ message: 'Venue simulator run finished', run }, 201);
    }
    const simRun = path.match(/^\/venue-simulator\/runs\/([^/]+)(?:\/(stop|reset))?$/);
    if (simRun && method === 'GET') {
      const run = (fixture.venueSimulatorRuns || []).find((r) => r.runId === decodeURIComponent(simRun[1]));
      if (!run) return json({ error: 'Simulator run not found', code: 'SIMULATOR_RUN_NOT_FOUND' }, 404);
      return json({ message: 'Venue simulator run', run });
    }
    if (simRun && method === 'POST' && simRun[2]) {
      const runId = decodeURIComponent(simRun[1]);
      const run = (fixture.venueSimulatorRuns || []).find((r) => r.runId === runId);
      if (!run) return json({ error: 'Simulator run not found', code: 'SIMULATOR_RUN_NOT_FOUND' }, 404);
      run.status = simRun[2] === 'reset' ? 'reset' : 'stopped';
      return json({ message: `Venue simulator run ${simRun[2]}`, run });
    }
    if (path === '/role-bindings/me' && method === 'GET') {
      const mine = (fixture.myAccounts || [{ ...fixture.operator, venues: venuesIn(home) }]).map((entry) => describe(entry, entry.venues));
      return json({
        bindings: [], tenants: mine.map((entry) => entry.operatorId), operators: mine, homeOperatorId: home, message: 'Your role bindings',
      });
    }
    if (path === '/role-bindings' && method === 'GET') {
      return json({ bindings: fixture.roleBindings, suspended: fixture.suspendedStaff, rolesElsewhere: fixture.rolesElsewhere, message: 'Role bindings' });
    }
    if (path === '/role-bindings' && method === 'POST') {
      const body = route.request().postDataJSON() || {};
      const binding = {
        bindingId: `bind-${fixture.roleBindings.length + 1}`,
        principal: body.principal,
        role: body.role,
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      };
      fixture.roleBindings.push(binding);
      return json({ message: 'Role binding granted', binding, cognitoSync: { synced: true } });
    }
    const roleBinding = path.match(/^\/role-bindings\/([^/]+)$/);
    if (roleBinding && method === 'DELETE') {
      fixture.roleBindings = fixture.roleBindings.filter((entry) => entry.bindingId !== decodeURIComponent(roleBinding[1]));
      return json({ message: 'Role binding removed' });
    }
    const operatorRestore = path.match(/^\/admin\/operators\/([^/]+)\/restore$/);
    if (operatorRestore && method === 'POST') {
      const operator = (fixture.operators || []).find((entry) => entry.operatorId === decodeURIComponent(operatorRestore[1]));
      if (!operator) return json({ error: 'Operator not found' }, 404);
      operator.status = 'active';
      return json({ message: 'Operator restored', operator });
    }
    const staffAction = path.match(/^\/staff\/([^/]+)\/(disable|suspend|enable)$/);
    if (staffAction && method === 'POST') {
      const principal = decodeURIComponent(staffAction[1]);
      fixture.suspendedStaff = fixture.suspendedStaff.filter((entry) => entry !== principal);
      if (staffAction[2] === 'suspend') fixture.suspendedStaff.push(principal);
      if (staffAction[2] === 'disable') {
        fixture.removedStaff.push({ principal, emergency: (route.request().postDataJSON() || {}).emergency === true });
        fixture.roleBindings = fixture.roleBindings.filter((entry) => entry.principal !== principal);
      }
      return json({ message: 'Staff updated', principal });
    }
    if (path === '/access-reviews/completion' && method === 'GET') {
      return json({ message: 'Access review completion', tenants: fixture.reviewCompletion });
    }
    if (path === '/access-reviews' && method === 'GET') {
      return json({ message: 'Access reviews', exemption: null, reviews: fixture.accessReviews });
    }
    const reviewPath = path.match(/^\/access-reviews\/([^/]+)(?:\/items\/([^/]+))?$/);
    if (reviewPath) {
      const review = fixture.accessReviews.find((entry) => entry.reviewId === decodeURIComponent(reviewPath[1]));
      if (!review) return json({ error: 'Access review not found' }, 404);
      if (method === 'POST') {
        const item = review.items.find((entry) => entry.bindingId === decodeURIComponent(reviewPath[2]));
        item.decision = route.request().postDataJSON().decision === 'confirm' ? 'confirmed' : 'removed';
        if (review.items.every((entry) => ['confirmed', 'removed'].includes(entry.decision))) review.status = 'completed';
      }
      return json({ message: 'Access review', review });
    }
    if (path === '/staff-invitations' && method === 'GET') {
      return json({ invitations: fixture.staffInvitations, message: 'Staff invitations' });
    }
    if (path === '/staff-invitations' && method === 'POST') {
      const body = route.request().postDataJSON() || {};
      const invitation = {
        inviteId: `inv-${fixture.staffInvitations.length + 1}`,
        email: body.email,
        role: body.role,
        scopeType: body.scopeType,
        scopeId: body.scopeId,
        status: 'pending',
        expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(),
      };
      fixture.staffInvitations.push(invitation);
      return json({
        message: 'Invitation sent',
        invitation,
        email: { status: 'queued', provider: 'ses' },
      });
    }
    if (path === '/staff-invitations/accept' && method === 'POST') {
      const { token } = route.request().postDataJSON() || {};
      if (token !== 'good-token') return json({ error: 'Invitation not found or already used', code: 'INVITATION_NOT_FOUND' }, 404);
      fixture.acceptedInvites.push(token);
      return json({ message: 'Invitation accepted' });
    }
    const resend = path.match(/^\/staff-invitations\/([^/]+)\/resend$/);
    if (resend && method === 'POST') {
      const invitation = fixture.staffInvitations.find((entry) => entry.inviteId === decodeURIComponent(resend[1]));
      if (!invitation) return json({ error: 'Invitation not found' }, 404);
      Object.assign(invitation, { status: 'pending', expiresAt: new Date(Date.now() + 7 * 86400000).toISOString() });
      return json({ message: 'Invitation sent again', invitation, email: { status: 'queued', provider: 'ses' } });
    }
    const staffInvite = path.match(/^\/staff-invitations\/([^/]+)$/);
    if (staffInvite && method === 'DELETE') {
      const inviteId = decodeURIComponent(staffInvite[1]);
      const invitation = fixture.staffInvitations.find((entry) => entry.inviteId === inviteId);
      if (invitation) invitation.status = 'revoked';
      return json({ message: 'Invitation revoked', inviteId });
    }

    const venueRoles = path.match(/^\/venues\/([^/]+)\/roles$/);
    if (venueRoles && method === 'GET') {
      const venueId = venueRoles[1];
      return json({
        venueId,
        assignments: fixture.assignments.filter((entry) => entry.venueId === venueId),
        message: 'Venue role assignments',
      });
    }
    if (venueRoles && method === 'POST') {
      const venueId = venueRoles[1];
      const body = route.request().postDataJSON();
      const assignment = {
        assignmentId: `asg-${fixture.assignments.length + 1}`,
        venueId,
        role: body.role,
        principal: body.principal || body.email || body.username,
      };
      fixture.assignments.push(assignment);
      return json({ assignment, message: 'Venue role assigned' });
    }
    if (path === '/users' && method === 'GET') {
      return json({ users: fixture.users, operator: fixture.operator, message: 'List of users' });
    }
    if (path === '/users' && method === 'POST') {
      const body = route.request().postDataJSON();
      const user = {
        userId: `user-new-${fixture.users.length + 1}`,
        name: body.name,
        email: body.email || '',
        enrollmentState: body.enrollmentState || 'pending',
        ageAttested: Boolean(body.ageAttested),
        safetyProfile: { heightCm: 170, weightKg: 70, strideCm: 72 },
      };
      fixture.users.push(user);
      return json({ user, message: 'User created' }, 201);
    }
    const enrollment = path.match(/^\/users\/([^/]+)\/enrollment$/);
    if (enrollment && method === 'PATCH') {
      const user = fixture.users.find((entry) => entry.userId === enrollment[1]);
      if (!user) {
        return json({ error: 'User not found' }, 404);
      }
      const next = route.request().postDataJSON()?.enrollmentState;
      const current = user.enrollmentState;
      if (current === next) {
        return json({ message: 'Enrollment state unchanged', user, idempotent: true });
      }
      if (!(fixture.transitions[current] || []).includes(next)) {
        return json({ error: `Cannot transition enrollment from ${current} to ${next}` }, 409);
      }
      user.enrollmentState = next;
      return json({ message: 'Enrollment state updated', from: current, to: next, user });
    }
    const userDetail = path.match(/^\/users\/([^/]+)$/);
    if (userDetail && method === 'GET') {
      const user = fixture.users.find((u) => u.userId === userDetail[1]) || fixture.users[0];
      return json({ user, message: 'User detail' });
    }
    if (/^\/users\/([^/]+)\/safety-profile$/.test(path) && method === 'GET') {
      const userId = path.split('/')[2];
      const user = fixture.users.find((u) => u.userId === userId) || fixture.users[0];
      return json({
        message: 'Safety profile',
        safetyProfile: user.safetyProfile || null,
      });
    }
    if (path === '/audit/logs' && method === 'GET') {
      return json({
        message: 'Audit log',
        entries: fixture.auditLogs || [],
        count: (fixture.auditLogs || []).length,
      });
    }
    if (path === '/support-grants' && method === 'GET') {
      return json({ message: 'Support access grants', grants: fixture.supportGrants || [] });
    }
    const endGrant = path.match(/^\/support-grants\/([^/]+)\/end$/);
    if (endGrant && method === 'POST') {
      const grant = (fixture.supportGrants || []).find((row) => row.grantId === endGrant[1]);
      if (!grant) return json({ error: 'Support access grant not found' }, 404);
      Object.assign(grant, { status: 'ended', endedAt: new Date().toISOString() });
      return json({ message: 'Support access ended', grant });
    }
    if (path === '/admin/feature-flags' && method === 'GET') {
      return json({ message: 'Feature flags', flags: fixture.featureFlags || [] });
    }
    const flagOverride = path.match(/^\/admin\/feature-flags\/([^/]+)\/overrides$/);
    if (flagOverride && method === 'PUT') {
      const body = route.request().postDataJSON() || {};
      const flag = (fixture.featureFlags || []).find((row) => row.flagId === flagOverride[1]);
      if (flag) Object.assign(flag, { enabled: body.enabled, override: true });
      return json({ message: 'Feature flag override saved', override: flag });
    }
    if (path === '/audit/data-export' && method === 'POST') {
      const body = route.request().postDataJSON() || {};
      return json(
        {
          message: 'Data export ready',
          exportId: 'exp-demo-001',
          exportStatus: 'ready',
          subjectUserId: body.subjectUserId || body.userId,
          payload: { user: null, sessions: [] },
        },
        202,
      );
    }
    if (path === '/audit/erasure' && method === 'POST') {
      const body = route.request().postDataJSON() || {};
      return json({
        message: 'Subject anonymized',
        subjectUserId: body.subjectUserId || body.userId,
        user: { erased: true, name: 'ANONYMIZED' },
      });
    }
    if (path === '/audit/ccpa-opt-out' && method === 'POST') {
      return json({
        message: 'CCPA opt-out recorded',
        subjectUserId: body.subjectUserId || body.userId,
        ccpaOptOut: true,
        dataSaleAllowed: false,
      });
    }
    if (path === '/audit/consents' && method === 'GET') {
      return json({ message: 'Consent records', consents: fixture.consents || [], count: 0 });
    }
    if (path === '/audit/consents' && method === 'POST') {
      return json(
        {
          message: 'Consent recorded',
          consent: {
            consentId: 'con-demo-001',
            userId: body.subjectUserId || body.userId,
            purpose: body.purpose,
            granted: true,
          },
        },
        201,
      );
    }
    if (/^\/audit\/consents\/[^/]+\/revoke$/.test(path) && method === 'POST') {
      return json({ message: 'Consent revoked', consent: { granted: false } });
    }
    if (path === '/audit/retention-policies' && method === 'GET') {
      return json({ message: 'Retention policies', policies: fixture.retentionPolicies || [] });
    }
    {
      const retentionMatch = path.match(/^\/audit\/retention-policies\/([^/]+)$/);
      if (retentionMatch && method === 'PUT') {
        const body = route.request().postDataJSON() || {};
        return json({
          message: 'Retention policy saved',
          policy: { dataClass: retentionMatch[1], retentionDays: body.retentionDays },
        });
      }
    }
    if (path === '/sessions' && method === 'GET') {
      const userId = url.searchParams.get('userId');
      const venueId = url.searchParams.get('venueId');
      const instanceId = url.searchParams.get('instanceId');
      let sessions = fixture.sessions || [];
      if (userId) sessions = sessions.filter((s) => s.userId === userId);
      if (venueId) sessions = sessions.filter((s) => s.venueId === venueId);
      if (instanceId) sessions = sessions.filter((s) => s.instanceId === instanceId);
      return json({ message: 'Sessions', sessions, count: sessions.length, cursor: null });
    }
    if (path === '/ops/logs' && method === 'GET') {
      const operatorId = url.searchParams.get('operatorId');
      let entries = fixture.opsLogs || [];
      if (operatorId && operatorId !== 'all') {
        entries = entries.filter((entry) => entry.operatorId === operatorId);
      }
      const correlationId = url.searchParams.get('correlationId');
      if (correlationId) {
        entries = entries.filter((entry) => entry.correlationId === correlationId);
      }
      return json({
        message: 'Operational logs',
        entries,
        scope: operatorId && operatorId !== 'all' ? 'operator' : 'all',
      });
    }
    if (path === '/ops/incidents' && method === 'GET') {
      const operatorId = url.searchParams.get('operatorId');
      let incidents = fixture.opsIncidents || [];
      if (operatorId && operatorId !== 'all') {
        incidents = incidents.filter((item) => item.operatorId === operatorId);
      }
      return json({
        message: 'Platform incidents',
        incidents,
        scope: operatorId && operatorId !== 'all' ? 'operator' : 'all',
      });
    }
    {
      const ackMatch = path.match(/^\/ops\/incidents\/([^/]+)\/ack$/);
      if (ackMatch && method === 'POST') {
        const incidentId = ackMatch[1];
        const incident = (fixture.opsIncidents || []).find((item) => item.incidentId === incidentId) || {
          incidentId,
          status: 'acknowledged',
        };
        incident.status = 'acknowledged';
        return json({ message: 'Incident acknowledged', incident });
      }
    }
    if (/^\/users\/([^/]+)\/sessions$/.test(path) && method === 'GET') {
      const userId = path.split('/')[2];
      const sessions = (fixture.sessions || []).filter((s) => s.userId === userId);
      return json({ sessions, userId, message: 'User sessions' });
    }
    if (/^\/sessions\/([^/]+)\/metrics$/.test(path) && method === 'GET') {
      const sessionId = path.split('/')[2];
      return json({
        message: 'Session metrics',
        sessionId,
        metrics: {
          durationSeconds: 600,
          distanceMeters: 1200,
          averageSpeedMps: 2,
          maxSpeedMps: 3.5,
          calories: 80,
          safetyEventCount: 1,
          vrSceneCount: 2,
          source: 'fixture',
        },
      });
    }
    if (/^\/sessions\/([^/]+)\/safety-events$/.test(path) && method === 'GET') {
      const sessionId = path.split('/')[2];
      return json({
        message: 'Session safety events',
        sessionId,
        safetyEvents: [{ t: 120, type: 'belt_stop', severity: 'warning' }],
      });
    }
    if (/^\/sessions\/([^/]+)\/export$/.test(path) && method === 'GET') {
      const sessionId = path.split('/')[2];
      const session = (fixture.sessions || []).find((s) => s.sessionId === sessionId) || {
        sessionId,
        userId: 'user-demo-001',
        status: 'completed',
      };
      return json({
        format: 'json',
        contentType: 'application/json',
        body: {
          sessionId,
          userId: session.userId,
          status: session.status,
          startTime: session.startTime,
          endTime: session.endTime || null,
          metrics: { durationSeconds: session.duration || 600 },
          timeline: { speed: [], vrScenes: [], safetyEvents: [] },
        },
      });
    }
    if (/^\/sessions\/([^/]+)$/.test(path) && method === 'GET') {
      const sessionId = path.split('/')[2];
      const session = (fixture.sessions || []).find((s) => s.sessionId === sessionId) || {
        sessionId,
        userId: 'user-demo-001',
        status: 'completed',
        mediaId: 'media-demo-001',
      };
      return json({ message: 'Session', session });
    }
    if (path === '/analytics/summary') {
      return json({
        sessionsCompleted: 5,
        sessionCount: 5,
        averageDurationSeconds: 120,
        utilizationRate: 0.12,
        playerCount: 2,
        activeDevices: 1,
        enrolledUsers: fixture.users.filter((u) => u.enrollmentState === 'active').length,
        weeklySessionTrend: [1, 2, 3],
        alerts: fixture.alerts.filter((a) => a.status === 'open'),
      });
    }
    if (path === '/analytics/fleet') {
      if (fixture.denyFleetAnalytics) {
        return json({ error: 'Cloud or fleet administrator required', code: 'ADMIN_REQUIRED' }, 403);
      }
      return json({
        message: 'Fleet analytics',
        sessionCount: 5,
        utilizationRate: 0.12,
        durationSeconds: 600,
        deviceCounts: { total: 2, online: 1, offline: 0, provisioned: 1, active: 0, decommissioned: 0 },
        openAlertCount: 1,
        venues: [
          {
            venueId: 'venue-demo-001',
            venueName: 'Demo Venue',
            deviceCount: 2,
            onlineCount: 1,
            sessionCount: 5,
            durationSeconds: 600,
          },
        ],
        devices: [
          {
            instanceId: 'instance-demo-001',
            displayName: 'Tread 1',
            status: 'online',
            sessionCount: 5,
            durationSeconds: 600,
          },
        ],
      });
    }
    if (/^\/analytics\/players\/[^/]+$/.test(path) && method === 'GET') {
      const userId = path.split('/')[3];
      const user = fixture.users.find((u) => u.userId === userId);
      if (!user) return json({ error: 'User not found' }, 404);
      return json({
        message: 'Player analytics',
        userId,
        playerName: user.name,
        sessionCount: 3,
        averageDurationSeconds: 400,
        distanceMeters: 1200,
        weeklySessionTrend: [0, 1, 0, 1, 0, 0, 1],
      });
    }
    if (/^\/users\/[^/]+\/push-tokens$/.test(path) && method === 'PUT') {
      return json({ message: 'Push token saved' });
    }
    if (path === '/alert-rules' && method === 'GET') {
      return json({
        message: 'Alert rules',
        rules: [
          {
            ruleId: 'rule-device-offline',
            name: 'Device offline',
            metric: 'device_status',
            severity: 'warning',
            enabled: true,
          },
        ],
      });
    }
    if (path === '/alerts' && method === 'GET') {
      const status = url.searchParams.get('status');
      let alerts = fixture.alerts;
      if (status) alerts = alerts.filter((a) => a.status === status);
      return json({ message: 'Alerts', alerts });
    }
    {
      const ackMatch = path.match(/^\/alerts\/([^/]+)\/ack$/);
      if (ackMatch && method === 'POST') {
        const alertId = ackMatch[1];
        const alert = fixture.alerts.find((a) => a.alertId === alertId);
        if (!alert) return json({ error: 'Alert not found' }, 404);
        alert.status = 'acknowledged';
        return json({ message: 'Alert acknowledged', alert: { ...alert } });
      }
    }
    if (path === '/notifications' && method === 'GET') {
      return json({ message: 'Notifications', notifications: fixture.notifications });
    }
    if (path === '/incidents' && method === 'GET') {
      return json({ message: 'Incidents', incidents: fixture.incidents });
    }
    if (path === '/incidents' && method === 'POST') {
      const body = route.request().postDataJSON() || {}
      const incident = {
        incidentId: `inc-mock-${fixture.incidents.length + 1}`,
        venueId: 'venue-demo-001',
        sessionId: body.sessionId || null,
        instanceId: body.instanceId || null,
        injured: Boolean(body.injured),
        description: body.description || '',
        legalHold: true,
        filedAt: new Date().toISOString(),
      }
      fixture.incidents.unshift(incident)
      return json({ message: 'Incident filed', incident }, 201)
    }
    {
      const release = path.match(/^\/incidents\/([^/]+)\/hold\/release$/)
      if (release && method === 'POST') {
        const incident = fixture.incidents.find((row) => row.incidentId === release[1])
        if (!incident) return json({ error: 'Incident not found' }, 404)
        incident.legalHold = false
        return json({ message: 'Hold released', incident })
      }
    }
    if (path === '/media' && method === 'GET') {
      return json({ media: fixture.media });
    }
    if (path === '/media/royalties' && method === 'GET') {
      const url = new URL(route.request().url());
      const from = url.searchParams.get('from');
      const to = url.searchParams.get('to');
      const period = url.searchParams.get('period') || (from || to ? 'custom' : 'all');
      const rows = fixture.media.map((item, index) => {
        const minutes = item.mediaId === 'm1' ? 25 : index === 0 ? 25 : 0;
        const pricePerMinute = item.pricePerMinute ?? 0.15;
        return {
          mediaId: item.mediaId,
          name: item.name,
          minutes,
          pricePerMinute,
          revenue: Math.round(minutes * pricePerMinute * 100) / 100,
        };
      });
      return json({
        message: 'Royalty report',
        period,
        from: from || null,
        to: to || null,
        rows,
      });
    }
    if (path === '/media' && method === 'POST') {
      const body = route.request().postDataJSON();
      const item = {
        mediaId: `m-new-${fixture.media.length + 1}`,
        name: body.name,
        description: body.description,
        pricePerMinute: body.pricePerMinute,
        version: 1,
        cover: body.cover || '',
        image: body.image || body.cover || '',
      };
      fixture.media.push(item);
      return json({ media: item, message: 'Content published' }, 201);
    }
    {
      const assetUploadMatch = path.match(/^\/media\/([^/]+)\/asset-upload-token$/);
      if (assetUploadMatch && method === 'POST') {
        const mediaId = assetUploadMatch[1];
        const body = route.request().postDataJSON() || {};
        const assetType = body.assetType === 'demoVideo' ? 'demoVideo' : 'image';
        const ext =
          typeof body.fileName === 'string' && body.fileName.includes('.')
            ? body.fileName.split('.').pop()
            : assetType === 'demoVideo'
              ? 'mp4'
              : 'png';
        const objectKey = `media-assets/${mediaId}/${assetType}/e2e.${ext}`;
        const uploadUrl = `https://s3.mock.local/${objectKey}`;
        return json({
          message: 'Media asset upload token issued',
          uploadToken: 'e2e-upload-token',
          mediaId,
          assetType,
          objectKey,
          uploadUrl,
          contentType: body.contentType || 'application/octet-stream',
          expiresInSeconds: 900,
          issuedAt: new Date().toISOString(),
          source: 's3',
          publicUrl: null,
        });
      }
    }
    {
      const mediaPatchMatch = path.match(/^\/media\/([^/]+)$/);
      if (mediaPatchMatch && method === 'PATCH') {
        const mediaId = mediaPatchMatch[1];
        const body = route.request().postDataJSON() || {};
        const item = fixture.media.find((entry) => entry.mediaId === mediaId);
        if (!item) {
          return json({ error: 'Media not found' }, 404);
        }
        // Capture last PATCH for Playwright assertions (no multi-MB data URLs).
        fixture.lastMediaPatch = { mediaId, body };
        if (body.imageObjectKey != null) {
          item.imageObjectKey = body.imageObjectKey;
          const signed = `https://signed.mock.local/${body.imageObjectKey}`;
          item.image = signed;
          item.cover = signed;
        } else {
          if (body.image != null) item.image = body.image;
          if (body.cover != null) item.cover = body.cover;
        }
        if (body.demoVideoObjectKey != null) {
          item.demoVideoObjectKey = body.demoVideoObjectKey;
          item.demoVideo = `https://signed.mock.local/${body.demoVideoObjectKey}`;
        } else if (body.demoVideo != null) {
          item.demoVideo = body.demoVideo;
        }
        if (body.name != null) item.name = body.name;
        if (body.description != null) item.description = body.description;
        if (body.objectKey != null) item.objectKey = body.objectKey;
        if (body.version != null) item.version = body.version;
        return json({ media: { ...item }, message: 'Media updated' });
      }
    }
    if (path === '/product-instances' && method === 'GET') {
      return json({ instances: fixture.instances });
    }
    if ((path === '/product-instances' || path === '/devices/provision') && method === 'POST') {
      const body = route.request().postDataJSON();
      if (!body.computeSerialNumber) {
        return json({ error: 'computeSerialNumber is required (ASSY-COMPUTE unique serial)' }, 400);
      }
      if (!body.commissioning?.goldenImageId || !body.commissioning?.selfTest) {
        return json({ error: 'commissioning.goldenImageId is required', code: 'COMMISSIONING_INCOMPLETE' }, 400);
      }
      const instance = {
        instanceId: 'instance-new',
        model: body.model,
        computeSerialNumber: body.computeSerialNumber,
        status: 'provisioned',
        firmwareVersion: '1.2.0-alpha',
        certificateThumbprint: 'abc123',
      };
      fixture.instances.push(instance);
      const oneTimeCredentials = {
        certificatePem: '-----BEGIN BANDIT ALPHA DEVICE CERTIFICATE-----\nDEMO\n-----END BANDIT ALPHA DEVICE CERTIFICATE-----',
        privateKeyPem: '-----BEGIN PRIVATE KEY-----\nDEMO\n-----END PRIVATE KEY-----',
        certificateCn: 'bandit-device-instance-new',
        certificateThumbprint: 'abc123',
        certificateSource: 'alpha-ephemeral',
      };
      return json(
        {
          instance,
          oneTimeCredentials,
          credentials: oneTimeCredentials,
          message: 'Device provisioned',
        },
        201,
      );
    }
    if (path.match(/^\/devices\/[^/]+\/activate$/) && method === 'POST') {
      const id = path.split('/')[2];
      const instance = fixture.instances.find((entry) => entry.instanceId === id);
      if (instance) {
        instance.status = 'active';
      }
      return json({ message: 'Device activated', instance: { instanceId: id, status: 'active' } });
    }
    if (path.match(/^\/devices\/[^/]+\/decommission$/) && method === 'POST') {
      const id = path.split('/')[2];
      return json({ message: 'Device decommissioned', instance: { instanceId: id, status: 'decommissioned' } });
    }
    if (path.match(/^\/devices\/[^/]+\/transfer$/) && method === 'POST') {
      const id = path.split('/')[2];
      return json({ message: 'Device transferred', instance: { instanceId: id, status: 'active' } });
    }
    if (path.match(/^\/devices\/[^/]+\/inventory$/) && method === 'GET') {
      return json({
        inventory: [
          { componentId: 'comp-1', category: 'HW', name: 'Compute', serialNumber: 'BA-SN-001', version: '1.0', status: 'ok' },
        ],
      });
    }
    if (path.match(/^\/devices\/[^/]+\/maintenance$/) && method === 'GET') {
      const id = path.split('/')[2];
      return json({ records: fixture.maintenance[id] || [], maintenance: fixture.maintenance[id] || [] });
    }
    if (path.match(/^\/devices\/[^/]+\/maintenance$/) && method === 'POST') {
      const id = path.split('/')[2];
      const body = route.request().postDataJSON();
      const record = {
        maintenanceId: `mnt-${Date.now()}`,
        type: body.type,
        description: body.description,
        performedAt: new Date().toISOString(),
        componentIds: body.componentIds || (body.componentId ? [body.componentId] : []),
      };
      fixture.maintenance[id] = [...(fixture.maintenance[id] || []), record];
      return json({ record, message: 'Maintenance recorded' }, 201);
    }
    if (path.startsWith('/updates/check')) {
      return json({ updateAvailable: true, latestVersion: '1.1', currentVersion: '1.0' });
    }
    if (path === '/updates/emergency-patch' && method === 'POST') {
      const body = route.request().postDataJSON();
      if (!body.reason || !body.targetVersion) {
        return json({ error: 'reason is required', code: 'EMERGENCY_PATCH_REASON_REQUIRED' }, 400);
      }
      if (!body.instanceId && !body.venueId && body.fleetScopeConfirmed !== true) {
        return json(
          { error: 'fleet scope confirmation required', code: 'FLEET_SCOPE_CONFIRMATION_REQUIRED' },
          400,
        );
      }
      return json({ message: 'Emergency patch queued', queuedCount: body.instanceId ? 1 : 2 }, 202);
    }
    if (path === '/reservations' && method === 'GET') {
      return json({ reservations: fixture.reservations });
    }
    if (path === '/reservations' && method === 'POST') {
      const body = route.request().postDataJSON();
      const slot = fixture.reservations.find((entry) => entry.slotId === body.slotId);
      if (slot) {
        slot.status = 'booked';
      }
      const notification = {
        notificationId: `notif-book-${body.slotId}`,
        status: 'queued',
        channel: 'email',
        template: 'reservation_confirmed',
      };
      fixture.notifications.unshift({
        ...notification,
        userId: body.userId || 'user-demo-001',
        templateId: notification.template,
      });
      return json({
        reservation: { slotId: body.slotId, userId: body.userId, status: 'booked' },
        message: 'Reservation confirmed',
        notification,
      }, 201);
    }
    if (path.match(/^\/reservations\/[^/]+\/cancel$/) && method === 'POST') {
      const slotId = path.split('/')[2];
      const slot = fixture.reservations.find((entry) => entry.slotId === slotId);
      if (slot) slot.status = 'cancelled';
      const notification = {
        notificationId: `notif-cancel-${slotId}`,
        status: 'queued',
        channel: 'email',
        template: 'reservation_cancelled',
      };
      fixture.notifications.unshift({
        ...notification,
        userId: slot?.userId || 'user-demo-001',
        templateId: notification.template,
      });
      return json({
        reservation: { slotId, status: 'cancelled' },
        message: 'Reservation cancelled',
        notification,
      });
    }
    if (path === '/entitlements/check') {
      const body = route.request().postDataJSON();
      const user = fixture.users.find((entry) => entry.userId === body.userId);
      const allowed = user?.enrollmentState === 'active';
      return json({ allowed, reason: allowed ? 'active_enrollment' : 'enrollment_not_active' });
    }
    if (path === '/sessions' && method === 'POST') {
      const body = route.request().postDataJSON() || {};
      const session = {
        sessionId: 'session-new',
        status: 'active',
        userId: body.userId || 'user-demo-001',
        mediaId: body.mediaId || 'm1',
        instanceId: body.instanceId || null,
        venueId: body.venueId || null,
        venueName: body.venueName || null,
        instanceDisplayName: body.instanceDisplayName || null,
        startTime: new Date().toISOString(),
        duration: 0,
      };
      fixture.sessions.unshift(session);
      return json({ session, message: 'Session created' }, 201);
    }
    if (path === '/notifications/send' && method === 'POST') {
      const body = route.request().postDataJSON() || {};
      const item = {
        notificationId: `notif-${fixture.notifications.length + 1}`,
        userId: body.userId || 'user-demo-001',
        channel: body.channel || 'email',
        templateId: body.template || 'session_reminder',
        status: 'queued',
      };
      fixture.notifications.unshift(item);
      return json({ notificationId: item.notificationId, status: item.status, message: 'Notification queued' }, 202);
    }
    if (path === '/support/tickets' && method === 'GET') {
      const status = url.searchParams.get('status');
      let tickets = fixture.tickets || [];
      if (status) tickets = tickets.filter((item) => item.status === status);
      return json({ tickets, message: 'Support tickets' });
    }
    if (path === '/support/tickets' && method === 'POST') {
      const body = route.request().postDataJSON() || {};
      const ticket = {
        ticketId: `ticket-${Date.now()}`,
        subject: body.subject,
        description: body.description || '',
        status: 'open',
        deviceId: body.deviceId || null,
        instanceId: body.deviceId || body.instanceId || null,
        createdAt: new Date().toISOString(),
        priority: body.priority || 'normal',
      };
      fixture.tickets = [...(fixture.tickets || []), ticket];
      return json({ ticket, message: 'Support ticket created' }, 201);
    }
    if (path === '/support/diagnostics/commands' && method === 'GET') {
      return json({ commands: fixture.diagCommands || [], message: 'Diagnostic commands' });
    }
    if (path === '/support/diagnostics/commands' && method === 'POST') {
      const body = route.request().postDataJSON() || {};
      const command = {
        commandId: `cmd-${Date.now()}`,
        deviceId: body.deviceId,
        command: body.command,
        status: 'queued',
      };
      fixture.diagCommands = [...(fixture.diagCommands || []), command];
      return json({ command, message: 'Diagnostic command queued' }, 202);
    }
    if (path === '/commerce/catalog' && method === 'GET') {
      return json({
        offerings: fixture.offerings,
        message: 'Commerce offerings',
      });
    }
    if (path === '/commerce/compatibility' && method === 'POST') {
      const body = route.request().postDataJSON() || {};
      const compatible =
        body.skuId !== 'BA-ADDON-DOME' || body.productId === 'bandit-arena-pro';
      return json({
        compatible,
        reasons: compatible ? [] : ['SKU not compatible with model'],
        message: compatible ? 'Offering compatible' : 'Offering not compatible',
      });
    }
    if (path === '/commerce/orders' && method === 'GET') {
      return json({ orders: fixture.orders || [], message: 'Commerce orders' });
    }
    if (path === '/commerce/quotes' && method === 'GET') {
      return json({ quotes: fixture.quotes || [], message: 'Commerce quotes' });
    }
    if (path.match(/^\/commerce\/quotes\/[^/]+$/) && method === 'GET') {
      const quoteId = path.split('/').pop();
      const quote = (fixture.quotes || []).find((item) => item.quoteId === quoteId);
      if (!quote) return json({ error: 'Quote not found', code: 'QUOTE_NOT_FOUND' }, 404);
      return json({ quote, message: 'Commerce quote' });
    }
    if (path === '/commerce/quotes' && method === 'POST') {
      const body = route.request().postDataJSON() || {};
      const line = (body.lines || [])[0] || {};
      const offering = (fixture.offerings || []).find((item) => item.skuId === line.skuId);
      const quantity = Math.max(1, Number(line.quantity) || 1);
      const unitPriceUsd = Number(offering?.unitPriceUsd) || 25000;
      const quote = {
        quoteId: `qte-${Date.now()}`,
        status: 'open',
        paymentTriggered: false,
        stream: offering?.stream || 'hardware',
        totalUsd: unitPriceUsd * quantity,
        unitCount: offering?.offeringType === 'primary_system' ? quantity : 0,
        lines: body.lines || [],
      };
      fixture.quotes = [...(fixture.quotes || []), quote];
      return json({ quote, message: 'Quote created (no payment)' }, 201);
    }
    if (path === '/commerce/orders' && method === 'POST') {
      const body = route.request().postDataJSON() || {};
      const line = (body.lines || [])[0] || {};
      if (line.skuId === 'BA-ADDON-DOME' && line.instanceId === 'i1') {
        return json(
          { error: 'SKU not compatible with model', code: 'OFFERING_INCOMPATIBLE', reasons: ['SKU not compatible with model'] },
          409,
        );
      }
      const order = {
        orderId: `ord-${Date.now()}`,
        status: 'submitted',
        stream: 'parts',
        totalUsd: 1600,
        lines: body.lines || [],
      };
      fixture.orders = [...(fixture.orders || []), order];
      return json({ order, message: 'Order created' }, 201);
    }
    if (path === '/billing/cycles' && method === 'GET') {
      return json({ cycles: fixture.cycles || [], message: 'Billing cycles' });
    }
    if (path === '/billing/cycles' && method === 'POST') {
      const body = route.request().postDataJSON() || {};
      const cycle = {
        cycleId: `cyc-${Date.now()}`,
        periodStart: body.periodStart,
        periodEnd: body.periodEnd,
        jurisdiction: body.jurisdiction || 'DEFAULT',
        amountDueUsd: 63488,
        status: 'open',
        paymentStatus: 'due',
      };
      fixture.cycles = [...(fixture.cycles || []), cycle];
      return json({ cycle, message: 'Billing cycle created' }, 201);
    }
    if (path.match(/^\/billing\/cycles\/[^/]+\/invoice$/) && method === 'POST') {
      const cycleId = path.split('/')[3];
      const invoice = {
        invoiceId: `inv-${Date.now()}`,
        cycleId,
        totalUsd: 63488,
        downloadUrl: `https://billing.local/invoices/inv-${Date.now()}.pdf`,
        downloadMode: 'placeholder',
      };
      return json({ invoice, message: 'Invoice generated' }, 201);
    }
    if (path.match(/^\/billing\/cycles\/[^/]+\/reconcile$/) && method === 'POST') {
      const cycleId = path.split('/')[3];
      const body = route.request().postDataJSON() || {};
      fixture.cycles = (fixture.cycles || []).map((cycle) =>
        cycle.cycleId === cycleId
          ? { ...cycle, status: 'reconciled', paymentStatus: 'reconciled', reconciledTransactionId: body.transactionId }
          : cycle,
      );
      const cycle = (fixture.cycles || []).find((item) => item.cycleId === cycleId);
      return json({ cycle, message: 'Billing cycle reconciled' });
    }
    if (path === '/billing/invoices' && method === 'GET') {
      return json({ invoices: [], message: 'Billing invoices' });
    }
    if (path === '/billing/tax-estimate' && method === 'POST') {
      return json({ taxRate: 0.0625, taxUsd: 0, message: 'Tax estimate' });
    }
    if (path === '/billing/revenue-report' && method === 'GET') {
      return json({
        streams: {
          hardware: 57000,
          maintenance: 2500,
          license: 2388,
          content: 0,
          royalty: 0,
          parts: 1600,
          placement: 0,
        },
        totalUsd: 63488,
        orderCount: 5,
        message: 'Revenue report',
      });
    }
    if (path === '/catalog/models' && method === 'GET') {
      return json({
        products: [
          {
            productId: 'bandit-arena-core',
            name: 'Bandit Arena Core',
            model: 'BanditArena-Core',
            modelGlbObjectKey: 'models/bandit-arena-core/model.glb',
            modelGlbUrl: null,
          },
          {
            productId: 'bandit-arena-pro',
            name: 'Bandit Arena Pro',
            model: 'BanditArena-Pro',
            modelGlbObjectKey: 'models/bandit-arena-pro/model.glb',
            modelGlbUrl: null,
          },
          {
            productId: 'bandit-arena-frontier',
            name: 'Bandit Arena Frontier',
            model: 'BanditArena-Frontier',
            modelGlbObjectKey: 'models/bandit-arena-frontier/model.glb',
            modelGlbUrl: null,
          },
        ],
        message: 'Treadmill models',
      });
    }
    if (path.match(/^\/products\/[^/]+\/inventory-preset$/) && method === 'GET') {
      const id = path.split('/')[2];
      return json({
        product: {
          productId: id,
          modelGlbObjectKey: id.startsWith('bandit-arena-') ? `models/${id}/model.glb` : null,
          modelGlbUrl: null,
        },
        inventory: [
          {
            componentId: 'hw-compute',
            category: 'hardware',
            name: 'On-device compute',
            partNumber: 'BA-COMPUTE-MINI',
            fieldReplaceable: true,
          },
          {
            componentId: 'cfg-tread-diameter',
            category: 'configuration',
            name: 'Tread diameter',
            configValue: id.includes('pro') ? '4.2' : '2.9',
            fieldReplaceable: false,
          },
        ],
        message: 'Model inventory preset',
      });
    }
    if (path === '/licenses' && method === 'GET') {
      return json({ licenses: fixture.licenses, message: 'Licenses' });
    }
    if (path === '/licenses' && method === 'POST') {
      const body = route.request().postDataJSON();
      const license = {
        licenseId: `lic-new-${fixture.licenses.length + 1}`,
        planId: body.planId || body.licenseTier || 'venue_pro',
        licenseTier: body.licenseTier || body.planId || 'venue_pro',
        status: 'active',
        assignedDeviceId: body.instanceId || null,
        expiresAt: null,
      };
      fixture.licenses.push(license);
      return json({ license, message: 'License issued' }, 201);
    }
    if (path === '/license-plans' && method === 'GET') {
      return json({
        plans: [
          {
            planId: 'content_basic',
            name: 'Content Basic',
            licenseTier: 'content_basic',
            maxDevices: 5,
            features: ['session', 'content_base'],
            contentEntitlements: ['media-demo-001'],
          },
          {
            planId: 'venue_pro',
            name: 'Venue Pro',
            licenseTier: 'venue_pro',
            maxDevices: 10,
            features: ['session', 'content_base', 'ota'],
            contentEntitlements: null,
          },
        ],
        message: 'License plans',
      });
    }
    const publicBooking = path.match(/^\/devices\/([^/]+)\/public-booking$/);
    if (publicBooking && method === 'PATCH') {
      const body = route.request().postDataJSON() || {};
      return json({
        device: { instanceId: publicBooking[1], publicBooking: body.publicBooking === true },
        message: body.publicBooking ? 'Treadmill included in public booking' : 'Treadmill excluded from public booking',
      });
    }
    const licenseAction = path.match(/^\/licenses\/([^/]+)\/(renew|revoke|assign)$/);
    if (licenseAction && method === 'POST') {
      const license = fixture.licenses.find((entry) => entry.licenseId === licenseAction[1]);
      if (!license) {
        return json({ error: 'License not found' }, 404);
      }
      if (licenseAction[2] === 'revoke') {
        license.status = 'revoked';
        return json({ license, message: 'License revoked' });
      }
      if (licenseAction[2] === 'renew') {
        license.expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
        return json({ license, message: 'License renewed' });
      }
      const body = route.request().postDataJSON();
      license.assignedDeviceId = body.instanceId;
      return json({ license, message: 'License assigned' });
    }

    if (path === '/play-groups' && method === 'GET') {
      return json({ groups: [] });
    }
    const availability = path.match(/^\/venues\/([^/]+)\/availability$/);
    if (availability && method === 'GET') {
      const start = new Date();
      start.setSeconds(0, 0);
      start.setMinutes(start.getMinutes() < 30 ? 0 : 30);
      const slot = (minutes) => new Date(start.getTime() + minutes * 60 * 1000).toISOString();
      const grid = {
        venueId: decodeURIComponent(availability[1]),
        timezone: 'UTC',
        open: slot(0),
        close: slot(90),
        holdMinutes: 10,
        machines: [
          { instanceId: 'instance-1', displayName: 'Tread 1' },
          { instanceId: 'instance-2', displayName: 'Tread 2' },
        ],
        reservations: [{
          slotId: 'slot-grid-1',
          resourceId: 'instance-1',
          startTime: slot(0),
          endTime: slot(30),
          status: 'booked',
          userId: 'user-demo-001',
        }],
        slots: [],
      };
      return json(fixture.availability ? fixture.availability(grid) : grid);
    }
    if (path === '/fleet/release-health' && method === 'GET') {
      return json({
        channel: 'stable',
        release: '1.3.0',
        sessions: 20,
        crashFreeRate: 0.9,
        stopped: true,
        reason: 'crash_free_below_threshold',
        message: 'Release health',
      });
    }
    const planWrite = path.match(/^\/license-plans\/([^/]+)$/);
    if (planWrite && method === 'PUT') {
      const body = route.request().postDataJSON() || {};
      return json({
        plan: { planId: planWrite[1], name: body.name, maxDevices: body.maxDevices, features: body.features },
        message: `Updated plan ${planWrite[1]}`,
      });
    }

    return json({ message: 'stub' });
  });
}

export async function mockDeviceApi(page, options: {
  treadmillState?: number
  trackingReady?: boolean
  trackingConfidence?: number
} = {}) {
  let currentSession: {
    active: boolean;
    userId?: string;
    displayName?: string;
    startedAt?: number;
    durationSec?: number;
  } = { active: false, durationSec: 0 };
  const treadmillState = options.treadmillState ?? 5
  const trackingReady = options.trackingReady ?? true
  const trackingConfidence = options.trackingConfidence ?? (trackingReady ? 1 : 0.1);

  const deviceJson = (route, body: object, status = 200) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

  const sessionPayload = () => {
    const tracking = {
      trackingConfidence,
      trackingFresh: trackingReady,
      trackingReady,
      lowConfidenceThreshold: 0.33,
    };
    if (!currentSession.active || !currentSession.startedAt) {
      return { ...currentSession, active: Boolean(currentSession.active), durationSec: 0, ...tracking };
    }
    return {
      ...currentSession,
      durationSec: Math.max(0, Math.floor((Date.now() - currentSession.startedAt) / 1000)),
      ...tracking,
    };
  };

  await page.route('**/config', async (route) => {
    if (route.request().method() === 'PUT') {
      return deviceJson(route, { ok: true });
    }
    return deviceJson(route, {
      composed: true,
      profile: 'lab-sim',
      providers: {
        skeleton: 'CameraSimulator',
        motors: 'MotorSimulator',
        tilt: 'MotorSimulator',
      },
      allowedCapabilities: ['simulation', 'prop.sword'],
      machine: { name: 'Lab Bench', version: '1.0.35' },
      logging: { log_level: 'info' },
      tread: { diameter_meters: 3, safety_wall_thickness_meters: 0.5 },
      openxr_runtime: { name: 'SteamVR' },
      services: [
        {
          name: 'CameraSimulator',
          enabled: true,
          lifecycle: 'session',
          startupSequence: 1,
          description: 'Simulated skeleton',
          executablePath: './CameraSimulator.exe',
          properties: {},
        },
        {
          name: 'UserController',
          enabled: true,
          lifecycle: 'core',
          startupSequence: 2,
          description: 'User state',
          executablePath: './UserController.exe',
          properties: {},
        },
      ],
    });
  });

  await page.route('**/session/current', async (route) => deviceJson(route, sessionPayload()));

  await page.route('**/session/start', async (route) => {
    const body = route.request().postDataJSON() || {};
    currentSession = {
      active: true,
      userId: body.userId,
      displayName: body.displayName || body.userId,
      startedAt: Date.now(),
      durationSec: 0,
    };
    return deviceJson(route, sessionPayload());
  });

  await page.route('**/session/end', async (route) => {
    currentSession = { active: false, durationSec: 0 };
    return deviceJson(route, sessionPayload());
  });

  await page.route('**/auth/info', async (route) =>
    deviceJson(route, {
      auth_enabled: true,
      operatorId: 'operator-demo-001',
      deviceId: 'instance-demo-001',
      deviceBound: true,
    }),
  );

  await page.route('**/telemetry/current', async (route) =>
    deviceJson(route, {
      tread: { vel: { x: 0, y: 0 }, speed: 0, dir: { x: 0, y: 1 }, tilt: 0, state: treadmillState },
      user: { pos: { x: 0, y: 0 }, vel: { x: 0, y: 0 }, facing: { x: 0, y: 1 }, status: 3, dist: 0, speed: 0 },
      avatar: { vel: { x: 0, y: 0 }, pos: { x: 0, y: 0 } },
      ts: Date.now(),
    }),
  );

  await page.route('**/telemetry/stats', async (route) =>
    deviceJson(route, { session: { durationSec: 12 }, avatar: { totalDistance: 4.2 } }),
  );

  await page.route('**/services/status', async (route) =>
    deviceJson(route, {
      services: [
        {
          serviceName: 'OpenXR_Driver',
          secondsSinceLastHeartbeat: 1,
          running: true,
          failed: false,
          registered: false,
          lifecycle: 'core',
          restartCount: 0,
          description: 'OpenXR',
          startupSequence: 1,
        },
      ],
    }),
  );

  await page.route('**/events/errors', async (route) => deviceJson(route, { events: [] }));
  await page.route('**/events/safety', async (route) => deviceJson(route, { events: [] }));
  await page.route('**/safety/stop', async (route) => deviceJson(route, { ok: true }));
  await page.route('**/safety/start', async (route) => deviceJson(route, { ok: true }));
  await page.route('**/session-code', async (route) => {
    const pathname = new URL(route.request().url()).pathname.replace(/\/$/, '');
    if (pathname !== '/session-code' && !pathname.endsWith('/session-code')) {
      return route.fallback();
    }
    if (pathname.includes('/players/') || pathname.includes('/devices/')) {
      return route.fallback();
    }
    if (route.request().method() !== 'POST') return route.fallback();
    return deviceJson(route, {
      code: '123456',
      expiresAt: new Date(Date.now() + 120_000).toISOString(),
      expiresInSeconds: 120,
      deviceId: 'instance-demo-001',
    }, 201);
  });
}

export async function mockConsoleApis(
  page,
  fixture: CloudFixture = createCloudFixture(),
  deviceOptions: {
    treadmillState?: number
    trackingReady?: boolean
    trackingConfidence?: number
  } = {},
) {
  await mockDeviceApi(page, deviceOptions);
  await mockCloudApi(page, fixture);
  return fixture;
}
