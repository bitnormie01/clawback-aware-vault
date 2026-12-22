extern crate std;

use crate::events::UnattributedLoss;
use crate::test::setup;
use soroban_sdk::testutils::Events as _;
use soroban_sdk::Event;

#[test]
fn sync_surplus_is_recorded_without_an_event() {
    let s = setup();
    let c = s.client();
    s.sac_admin().mint(&s.vault, &1_000);
    assert_eq!(c.reconcile(), 0);
    assert_eq!(s.env.events().all().filter_by_contract(&s.vault).events().len(), 0);
    assert_eq!(c.total_assets(), 1_000);
}

#[test]
fn sync_unnamed_clawback_is_booked_once_with_an_event() {
    let s = setup();
    let c = s.client();
    s.sac_admin().mint(&s.vault, &1_000);
    c.reconcile();
    s.sac_admin().clawback(&s.vault, &200);
    // the view already shows the loss before anyone reconciles
    assert_eq!(c.total_assets(), 800);
    assert_eq!(c.reconcile(), 200);
    assert_eq!(
        s.env.events().all().filter_by_contract(&s.vault),
        [UnattributedLoss { amount: 200, total_assets_after: 800 }.to_xdr(&s.env, &s.vault)]
    );
    assert_eq!(c.reconcile(), 0);
}
