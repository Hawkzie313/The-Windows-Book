librqbit 9.1.0 by Igor Katson (Apache-2.0, https://github.com/ikatson/rqbit), changed by The Windows Book:

- `torrent_state/live/peer/stats/snapshot.rs`: `PeerStats` also tells whether the other side has the whole torrent (`seeder`),
  how many pieces it has (`pieces`) and whether it wants something from us (`interested`).
- `lib.rs`: `PeerStatsFilter` and `PeerStatsSnapshot` can be named from outside.
- The web page, the examples and the test files of the original package are left out.
