import sys
import unittest
from pathlib import Path

sys.path.append(str(Path(__file__).resolve().parents[1]))

from app.services.clearance import ClearanceService


class ClearanceServiceTests(unittest.TestCase):
    def setUp(self):
        self.clearance = ClearanceService()

        self.short_route = [
            [32.7246, 74.8584],  # j003
            [32.7289, 74.8643],  # j005
            [32.7335, 74.8660],  # j006
        ]
        self.long_route = [
            [32.7169, 74.8653],  # j001
            [32.7246, 74.8584],  # j003
            [32.7289, 74.8643],  # j005
            [32.7335, 74.8660],  # j006
        ]

    def test_trip_start_maps_ordered_monitored_junctions(self):
        snapshot = self.clearance.start_route("AMB-TEST", "ambulance", self.short_route)
        planned_ids = [junction["junction_id"] for junction in snapshot["planned_junctions"]]
        self.assertEqual(planned_ids, ["j003", "j005", "j006"])
        self.assertEqual(snapshot["next_junction"]["junction_id"], "j003")

    def test_location_update_removes_passed_junction(self):
        self.clearance.start_route("AMB-TEST", "ambulance", self.short_route)
        snapshot, changed = self.clearance.update_position("AMB-TEST", 32.7246, 74.8584)

        self.assertTrue(changed)
        remaining_ids = [junction["junction_id"] for junction in snapshot["remaining_junctions"]]
        self.assertEqual(remaining_ids, ["j005", "j006"])
        self.assertEqual(snapshot["next_junction"]["junction_id"], "j005")


if __name__ == "__main__":
    unittest.main()
