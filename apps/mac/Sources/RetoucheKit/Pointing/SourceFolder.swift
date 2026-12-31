import Foundation

/// The folder this Retouche was built from. Nil in a released one. `scripts/build-app.ts` writes it.
///
/// Whoever has it may be working on Retouche, so their pointer sees Retouche too. For anyone else its windows are
/// only in the way.
let ownSourceFolder = Bundle.main.object(forInfoDictionaryKey: "RetoucheSourceFolder") as? String
