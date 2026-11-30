// Short sentences for a sync code the phone already stored.
// The attendance screen and the offline shell share these words so a refused
// mark is described the same way in both places.

export function explainSyncCode(code: string): string {
  switch (code) {
    case "forbidden":
      return "This account cannot record that class.";
    case "wrong_center":
      return "That class belongs to another center.";
    case "not_enrolled":
      return "That learner is not enrolled in the class.";
    case "unknown_class":
      return "That class is not on the server.";
    case "different_mark":
      return "This mark does not match the one already saved.";
    case "invalid_correction":
      return "The correction does not match an earlier mark.";
    case "invalid_event":
      return "This mark cannot be sent as it is saved.";
    case "oversized":
      return "This mark is too large to send.";
    case "predecessor":
      return "The earlier mark has not reached the server yet.";
    case "database":
      return "The server could not finish saving. It will be tried again.";
    case "network":
    case "timeout":
      return "The server could not be reached. It will be tried again.";
    case "server":
    case "rate_limited":
      return "The server was busy. It will be tried again.";
    default:
      return "This mark was not confirmed.";
  }
}
