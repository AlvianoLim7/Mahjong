// Free public message relays. Every message is encrypted before it leaves the phone.
// All of them are used at once, so the game keeps going if one is down.
export const RELAYS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
];
