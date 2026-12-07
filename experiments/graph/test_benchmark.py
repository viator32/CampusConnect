import unittest

from benchmark import Fixture, make_fixture, oracle


class FixtureTest(unittest.TestCase):
    def test_seed_is_reproducible_without_duplicate_memberships(self):
        fixture = make_fixture(25, 16, 5, 42)
        self.assertEqual(fixture, make_fixture(25, 16, 5, 42))
        self.assertNotEqual(fixture, make_fixture(25, 16, 5, 43))
        self.assertEqual(len(fixture.edges), len(set(fixture.edges)))
        self.assertEqual(len(fixture.edges), 1 + (25 - 2) * 5)

    def test_disconnected_and_unknown_students_return_no_clubs(self):
        score = oracle(make_fixture(25, 16, 5, 42))
        self.assertEqual(score(1, 10), [])
        self.assertEqual(score(2, 10), [])
        self.assertEqual(score(26, 10), [])

    def test_deduplicates_mutual_peers_excludes_existing_clubs_and_breaks_ties(self):
        fixture = Fixture(4, 6, (
            (1, 1), (1, 2), (2, 1), (2, 2), (2, 3), (2, 4), (3, 1), (3, 4), (3, 5), (4, 6),
        ))
        score = oracle(fixture)
        self.assertEqual(score(1, 10), [(4, 2), (3, 1), (5, 1)])
        self.assertEqual(score(1, 2), [(4, 2), (3, 1)])

    def test_strict_second_layer_excludes_direct_peers_and_deduplicates_paths(self):
        fixture = Fixture(5, 6, (
            (1, 1), (2, 1), (2, 2), (2, 3), (3, 1), (3, 2), (3, 3),
            (4, 2), (4, 3), (4, 4), (5, 3), (5, 4), (5, 5),
        ))
        score = oracle(fixture)
        self.assertEqual(score(1, 10, 1), [(2, 2), (3, 2)])
        self.assertEqual(score(1, 10, 2), [(3, 2), (4, 2), (2, 1), (5, 1)])
        self.assertEqual(score(99, 10, 2), [])


if __name__ == "__main__":
    unittest.main()
