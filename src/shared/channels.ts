export const CH = {
  getState: 'state:get', state: 'state', command: 'command', reading: 'reading', page: 'settings:page',
  drag: 'float:drag', drop: 'float:drop', width: 'float:width', hover: 'float:hover',
  trackGet: 'track:get', trackFile: 'track:file', trackPictures: 'track:pictures', trackSync: 'track:sync', trackMoved: 'track:moved',
  panelHeight: 'panel:height', panelClose: 'panel:close',
  rotationGet: 'rotation:get', rotationSave: 'rotation:save', rotationPage: 'rotation:page', pictureSave: 'picture:save', pictureClear: 'picture:clear',
  mitigationGet: 'mitigation:get', mitigationSave: 'mitigation:save', mitigationPage: 'mitigation:page', logsConnect: 'logs:connect', logsRead: 'logs:read', logsPull: 'logs:pull',
  picked: 'select:picked', selectCancel: 'select:cancel',
  watchConfig: 'watch:config', watchReading: 'watch:reading', watchBeat: 'watch:beat', watchMiddle: 'watch:middle', monitor: 'monitor',
  deskGet: 'desk:get', desk: 'desk', deskDo: 'desk:do', chatGet: 'desk:chat-get', chat: 'desk:chat', cue: 'desk:cue', runsGet: 'desk:runs-get', runs: 'desk:runs', report: 'desk:report', eyes: 'desk:eyes', bubbleShow: 'bubble:show', bubbleClose: 'bubble:close', bubbleStay: 'bubble:stay', bubbleGet: 'bubble:get', bubble: 'bubble', bubbleAreas: 'bubble:areas', bubbleType: 'bubble:type', bubbleNext: 'bubble:next', bubbleHold: 'bubble:hold', fleetGet: 'fleet:get', fleet: 'fleet',
  talksList: 'talks:list', talksRead: 'talks:read', talksOpen: 'talks:open',
  recordStart: 'record:start', recordStop: 'record:stop', recordChunk: 'record:chunk', recordEvents: 'record:events',
} as const;
